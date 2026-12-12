import { expect, it } from 'vitest';
import { advanceDoor, easeDoor } from './doorMotion';

it('eases towards each stop, reverses cleanly and skips movement with effects off', () => {
  const half = advanceDoor('shutter', 0, true, 260, true);
  expect(half).toBe(0.5);
  expect(advanceDoor('shutter', half, false, 130, true)).toBe(0.25);
  expect(advanceDoor('smokers', 0, true, 800, true)).toBe(1);
  expect(advanceDoor('badge', half, false, 0, false)).toBe(0);
  expect(easeDoor(0.1)).toBeLessThan(0.1);
  expect(easeDoor(0.9)).toBeGreaterThan(0.9);
});
