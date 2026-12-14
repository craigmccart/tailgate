import { describe, expect, it } from 'vitest';
import { AUDIO } from '../config/audio';

describe('photograph confirmation cue', () => {
  it('starts immediately and closes with a distinct lower click in under 200 ms', () => {
    const snap = AUDIO.photograph[0];
    const close = AUDIO.photograph[AUDIO.photograph.length - 1];
    expect(snap.delayMs).toBe(0);
    expect(close.delayMs).toBeGreaterThanOrEqual(55);
    expect(close.cutoffHz).toBeLessThan(snap.cutoffHz);
    for (const part of AUDIO.photograph) {
      expect(part.delayMs + part.attackMs + part.decayMs).toBeLessThan(200);
      expect(part.peakGain).toBeGreaterThan(0);
    }
  });
});
