import { describe, expect, it } from 'vitest';
import { ART } from '../config/art';
import { FEED } from '../config/feed';
import { grainStep } from './grainStep';

describe('grainStep', () => {
  it('never re-rolls a fixed grain (step 0)', () => {
    let next = 0;
    for (const now of [0, 16, 150, 10_000, 1e9]) {
      const r = grainStep(now, next, 0);
      expect(r.reroll).toBe(false);
      next = r.nextAtMs;
    }
  });
  it('treats a negative step as fixed too', () => {
    expect(grainStep(500, 0, -10).reroll).toBe(false);
  });
  it('re-rolls once the step is due and schedules the next', () => {
    expect(grainStep(150, 150, 150)).toEqual({ reroll: true, nextAtMs: 300 });
  });
  it('waits while the step is not yet due', () => {
    expect(grainStep(100, 150, 150)).toEqual({ reroll: false, nextAtMs: 150 });
  });
});

describe('grain defaults (ruling F-2)', () => {
  it('keeps the feed grain fixed by default', () => {
    expect(FEED.grain.stepMs).toBe(0);
  });
  it('keeps the multiplexer grain fixed by default', () => {
    expect(ART.cctv.grainStepMs).toBe(0);
  });
});
