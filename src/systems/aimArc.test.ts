import { describe, expect, it } from 'vitest';
import { aimArcDots, aimArcPoint, reticleRadius } from './aimArc';

const shape = { dotSpacingPx: 18, bulgeRatio: 0.12, maxBulgePx: 28 };
const player = { x: 100, y: 200 };

/** How far along the player-to-aim line a point sits, in px. */
function along(p: { x: number; y: number }, end: { x: number; y: number }): number {
  const dx = end.x - player.x;
  const dy = end.y - player.y;
  const d = Math.hypot(dx, dy);
  return ((p.x - player.x) * dx + (p.y - player.y) * dy) / d;
}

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

describe('aimArcDots', () => {
  it('is empty when the aim sits on the player', () => {
    expect(aimArcDots(player, player, shape)).toEqual([]);
  });
  it('places dots evenly along the arc at the configured spacing', () => {
    const end = { x: 400, y: 260 };
    const dots = aimArcDots(player, end, shape);
    expect(dots.length).toBeGreaterThan(5);
    expect(Math.hypot(dots[0].x - player.x, dots[0].y - player.y)).toBeCloseTo(18, 0);
    for (let i = 1; i < dots.length; i++) {
      const gap = Math.hypot(dots[i].x - dots[i - 1].x, dots[i].y - dots[i - 1].y);
      expect(gap).toBeGreaterThan(17);
      expect(gap).toBeLessThanOrEqual(18.01);
    }
  });
  it('never puts a dot past the aim point, in any direction', () => {
    for (let deg = 0; deg < 360; deg += 15) {
      const rad = (deg * Math.PI) / 180;
      for (const dist of [20, 90, 340]) {
        const end = { x: player.x + Math.cos(rad) * dist, y: player.y + Math.sin(rad) * dist };
        for (const dot of aimArcDots(player, end, shape)) {
          const a = along(dot, end);
          expect(a).toBeGreaterThan(0);
          expect(a).toBeLessThan(dist);
        }
      }
    }
  });
  it('draws no dot on the aim point itself, where the reticle sits', () => {
    const end = { x: 100 + 18 * 10, y: 200 };
    const dots = aimArcDots(player, end, { ...shape, bulgeRatio: 0 });
    const last = dots[dots.length - 1];
    expect(Math.hypot(last.x - end.x, last.y - end.y)).toBeGreaterThan(1);
  });
});

describe('reticleRadius', () => {
  const sizes = { reticleRadiusPx: 3, reticleClampedRadiusPx: 1.6 };
  it('is full size inside throw range', () => {
    expect(reticleRadius(false, sizes)).toBe(3);
  });
  it('is small while the aim is clamped at maximum range', () => {
    expect(reticleRadius(true, sizes)).toBe(1.6);
  });
});
