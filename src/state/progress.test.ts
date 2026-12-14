import schedule from '../../public/data/levels.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', undefined);
});
afterEach(() => vi.unstubAllGlobals());

const fresh = async () => {
  (await import('./levels')).initLevelRegistry(schedule);
  return import('./progress');
};

describe('hasSavedProgress', () => {
  it('is false on a fresh profile', async () => {
    expect((await fresh()).hasSavedProgress()).toBe(false);
  });
  it('is true once a briefing has been read', async () => {
    const p = await fresh();
    p.markBriefingSeen('building-c');
    expect(p.hasSavedProgress()).toBe(true);
  });
  it('is true once a contract has been completed', async () => {
    const p = await fresh();
    p.recordCompletion('building-c', 'GHOST', 120, 1);
    expect(p.hasSavedProgress()).toBe(true);
  });
});

describe('contract availability', () => {
  const availability = async () => schedule.levels.map((await fresh()).canStartContract);

  it('keeps both later contracts locked through the briefing', async () => {
    expect(await availability()).toEqual([true, false, false]);
    (await fresh()).markBriefingSeen('building-c');
    expect(await availability()).toEqual([true, false, false]);
  });

  it('opens both later contracts on the first report at any rating', async () => {
    const p = await fresh();
    p.recordCompletion('building-c', 'DETAINED', 224, 1);
    expect(await availability()).toEqual([true, true, true]);
    expect(p.canStartContract({ playable: false, requiresCompletion: 'building-c' })).toBe(false);
  });

  it.each([0, 1])('keeps both locked after %i legacy completions without photo proof', async (completions) => {
    const levels = {
      'building-c': { completions, bestRating: completions ? 'GHOST' : null },
      'data-centre': { unlocked: true, completions: 0 },
      warehouse: { unlocked: true, completions: 0 },
    };
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ version: 1, levels }) });
    expect(await availability()).toEqual([true, false, false]);
    const p = await fresh();
    expect(p.getLevelProgress('building-c').bestRating).toBe(levels['building-c'].bestRating);
    p.recordCompletion('building-c', 'NOISY', 260, 1);
    expect(await availability()).toEqual([true, true, true]);
  });

  it('keeps a qualifying report after a reload and ignores a probe-only report', async () => {
    let saved = '';
    vi.stubGlobal('localStorage', { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value; } });
    const p = await fresh();
    p.recordCompletion('building-c', 'GHOST', 71, 0);
    expect(await availability()).toEqual([true, false, false]);
    p.recordCompletion('building-c', 'NOISY', 300, 1);
    vi.resetModules();
    expect(await availability()).toEqual([true, true, true]);
  });
});

describe('campaign sign-off', () => {
  it.each(['warehouse', 'data-centre'])('recognises %s last and celebrates once', async last => {
    const p = await fresh();
    p.recordCompletion('building-c', 'NOISY', 45, 1);
    p.recordCompletion(last === 'warehouse' ? 'data-centre' : 'warehouse', 'GHOST', 35, 0);
    expect(p.pendingCampaignAward()).toBe(false);
    p.recordCompletion(last, 'DETAINED', 85, 0);
    expect(p.pendingCampaignAward()).toBe(true);
    p.acknowledgeCampaign();
    p.recordCompletion(last, 'GHOST', 34, 0);
    expect(p.pendingCampaignAward()).toBe(false);
  });

  it('recognises existing saves and honours the first contract evidence requirement', async () => {
    const levels = Object.fromEntries(schedule.levels.map(l => [l.id, { completions: 1, bestPhotoCount: 0 }]));
    vi.stubGlobal('localStorage', { getItem: () => JSON.stringify({ version: 1, levels }) });
    const p = await fresh();
    expect(p.pendingCampaignAward()).toBe(false);
    p.recordCompletion('building-c', 'PROFESSIONAL', 65, 1);
    expect(p.pendingCampaignAward()).toBe(true);
  });
});
