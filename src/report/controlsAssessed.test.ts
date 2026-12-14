import { describe, expect, it } from 'vitest';
import {
  CONTROL_LIMITS,
  assessControls,
  parseControls,
  validateControls,
  type AssessStats,
} from './controlsAssessed';

const cams = {
  cameras: [
    { id: 'a', circuitId: 'server' },
    { id: 'b', circuitId: 'office' },
  ],
  breaker: { circuits: ['server'] },
  console: { x: 0, y: 0 },
};
const blank: AssessStats = {
  ingressRoutes: [], feedsFrozen: [], breakerThrown: 0, cameraCover: {},
  disguiseWornAtMs: null, secondaries: {}, plantedAtMs: null,
};
const schedule = parseControls({
  controls: [
    { id: 'fire-door', name: 'Fire door', bypassedIf: ['ingress:smokers'] },
    { id: 'cctv-a', name: 'Server CCTV', cameras: ['a'] },
    { id: 'cctv-b', name: 'Office CCTV', cameras: ['b'] },
    { id: 'console', name: 'Console', bypassedIf: ['anyFeedLooped'] },
  ],
});
const verdicts = (stats: Partial<AssessStats>) =>
  Object.fromEntries(assessControls({ ...blank, ...stats }, schedule, cams).map((c) => [c.id, c]));

describe('assessControls', () => {
  it('reports NOT EXERCISED with no basis for an untouched run', () => {
    for (const c of assessControls(blank, schedule, cams)) {
      expect(c.verdict).toBe('NOT EXERCISED');
      expect(c.basis).toBe('');
    }
  });
  it('marks a door BYPASSED when its route was used', () => {
    expect(verdicts({ ingressRoutes: ['smokers'] })['fire-door']).toMatchObject({ verdict: 'BYPASSED', basis: 'Entry recorded' });
  });
  it('a looped feed bypasses that camera and the console, not the other camera', () => {
    const v = verdicts({ feedsFrozen: ['a'] });
    expect(v['cctv-a']).toMatchObject({ verdict: 'BYPASSED', basis: 'Feed looped at console' });
    expect(v.console.verdict).toBe('BYPASSED');
    expect(v['cctv-b'].verdict).toBe('NOT EXERCISED');
  });
  it('the breaker bypasses only CCTV on a cut circuit', () => {
    const v = verdicts({ breakerThrown: 1 });
    expect(v['cctv-a']).toMatchObject({ verdict: 'BYPASSED', basis: 'Power cut at breaker' });
    expect(v['cctv-b'].verdict).toBe('NOT EXERCISED');
  });
  it('crossing live cover without a loop or the breaker is EVADED', () => {
    expect(verdicts({ cameraCover: { b: 'crossed' } })['cctv-b']).toMatchObject({ verdict: 'EVADED', basis: 'Crossed live cover' });
  });
  it('a camera that noticed the player is never EVADED', () => {
    expect(verdicts({ cameraCover: { b: 'noticed' } })['cctv-b']).toMatchObject({ verdict: 'NOT EXERCISED', basis: 'Noticed, see detections' });
  });
  it('bypass outranks evade and noticed', () => {
    expect(verdicts({ cameraCover: { a: 'crossed' }, feedsFrozen: ['a'] })['cctv-a'].verdict).toBe('BYPASSED');
    expect(verdicts({ cameraCover: { a: 'noticed' }, breakerThrown: 1 })['cctv-a'].verdict).toBe('BYPASSED');
  });
  it('never gives EVADED to a control without cameras', () => {
    const all = verdicts({
      ingressRoutes: ['smokers', 'reception', 'shutter'], feedsFrozen: ['a', 'b'], breakerThrown: 1,
      cameraCover: { a: 'crossed', b: 'crossed' }, disguiseWornAtMs: 1, secondaries: { workstation: 1 }, plantedAtMs: 1,
    });
    expect(all['fire-door'].verdict).not.toBe('EVADED');
    expect(all.console.verdict).not.toBe('EVADED');
  });
  it('keeps file order', () => {
    expect(assessControls(blank, schedule, cams).map((c) => c.id)).toEqual(['fire-door', 'cctv-a', 'cctv-b', 'console']);
  });
});

describe('parseControls', () => {
  it('returns nothing for malformed data and drops nameless entries', () => {
    expect(parseControls(undefined)).toEqual([]);
    expect(parseControls({ controls: 'x' })).toEqual([]);
    expect(parseControls({ controls: [{ id: 'x' }, { id: 'y', name: 'Y', bypassedIf: ['planted'] }] })).toHaveLength(1);
  });
  it('drops entries whose evidence lists are not string arrays', () => {
    expect(parseControls({ controls: [
      { id: 'a', name: 'A', bypassedIf: 'planted' },
      { id: 'b', name: 'B', cameras: 'office' },
      { id: 'c', name: 'C', cameras: ['office', 7] },
      { id: 'd', name: 'D', bypassedIf: ['planted'] },
    ] }).map((c) => c.id)).toEqual(['d']);
  });
});

describe('validateControls', () => {
  it('accepts a good schedule', () => {
    expect(validateControls(schedule, cams)).toEqual([]);
  });
  it('rejects unknown tokens, unknown cameras, mixed kinds and long names', () => {
    expect(validateControls([{ id: 'x', name: 'X', bypassedIf: ['teleport'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'X', cameras: ['zzz'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'X', cameras: ['a'], bypassedIf: ['planted'] }], cams)).not.toEqual([]);
    expect(validateControls([{ id: 'x', name: 'N'.repeat(CONTROL_LIMITS.maxNameChars + 1), bypassedIf: ['planted'] }], cams)).not.toEqual([]);
  });
  it('rejects a console control on a site with no console', () => {
    const noConsole = { cameras: cams.cameras, breaker: cams.breaker };
    expect(validateControls([{ id: 'c', name: 'C', bypassedIf: ['anyFeedLooped'] }], noConsole)).not.toEqual([]);
  });
  it('keeps every basis inside its column', () => {
    for (const basis of ['Entry recorded', 'Console used', 'Breaker thrown', 'Hi-vis worn on site', 'Photo evidence taken', 'Site task completed', 'Feed looped at console', 'Power cut at breaker', 'Crossed live cover', 'Noticed, see detections']) {
      expect(basis.length).toBeLessThanOrEqual(CONTROL_LIMITS.maxBasisChars);
    }
  });
});
