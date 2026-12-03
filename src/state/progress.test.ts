import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('localStorage', undefined);
});
afterEach(() => vi.unstubAllGlobals());

const fresh = () => import('./progress');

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
    p.recordCompletion('building-c', 'GHOST', 120);
    expect(p.hasSavedProgress()).toBe(true);
  });
});
