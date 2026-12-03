import { describe, expect, it } from 'vitest';
import { pointerAimPoint, stickAimPoint } from './aimPoint';

describe('stickAimPoint', () => {
  it('sits at full range along the stick direction', () => {
    const p = stickAimPoint(100, 100, 3, 4, 200);
    expect(p.x).toBeCloseTo(220);
    expect(p.y).toBeCloseTo(260);
  });
  it('is never marked clamped: the stick sets direction only, and max range is a real landing point', () => {
    expect(stickAimPoint(0, 0, 1, 0, 200).clamped).toBe(false);
    expect(stickAimPoint(0, 0, -0.2, 0.9, 200).clamped).toBe(false);
  });
});

describe('pointerAimPoint', () => {
  it('passes a pointer inside range straight through, unclamped', () => {
    expect(pointerAimPoint(0, 0, 30, 40, 200)).toEqual({ x: 30, y: 40, clamped: false });
  });
  it('pins a pointer past range at max range and marks it clamped', () => {
    const p = pointerAimPoint(0, 0, 300, 400, 200);
    expect(p.x).toBeCloseTo(120);
    expect(p.y).toBeCloseTo(160);
    expect(p.clamped).toBe(true);
  });
});
