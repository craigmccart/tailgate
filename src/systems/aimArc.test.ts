import { describe, expect, it } from 'vitest';
import { aimArcPoint } from './aimArc';

const shape = { dotSpacingPx: 18, bulgeRatio: 0.12, maxBulgePx: 28 };
const player = { x: 100, y: 200 };

describe('aimArcPoint', () => {
  it('starts at the player', () => {
    const p = aimArcPoint(player, { x: 400, y: 200 }, 0, shape);
    expect(p.x).toBeCloseTo(100);
    expect(p.y).toBeCloseTo(200);
  });
  it('ends exactly at the aim point', () => {
    const p = aimArcPoint(player, { x: 400, y: 260 }, 1, shape);
    expect(p.x).toBeCloseTo(400);
    expect(p.y).toBeCloseTo(260);
  });
  it('bulges up the screen like a lob on a sideways throw', () => {
    const mid = aimArcPoint(player, { x: 400, y: 200 }, 0.5, shape);
    expect(mid.y).toBeLessThan(200);
  });
  it('scales the bulge with distance, up to the cap', () => {
    const near = aimArcPoint(player, { x: 200, y: 200 }, 0.5, shape);
    const far = aimArcPoint(player, { x: 400, y: 200 }, 0.5, shape);
    const furthest = aimArcPoint(player, { x: 1100, y: 200 }, 0.5, shape);
    expect(200 - near.y).toBeLessThan(200 - far.y);
    expect(200 - furthest.y).toBeCloseTo(shape.maxBulgePx);
  });
});
