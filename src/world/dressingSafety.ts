import type { Rect } from '../systems/occlusion';

/**
 * Phase 24: the distance and overlap maths behind the dressing safety tests
 * (P24-11, P24-17). Pure, no Phaser, so the tests run in node.
 */

/** Shortest distance from point p to the segment a-b; past either end it measures to that end. */
export function pointSegmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** True when (x, y) lies in the rectangle grown by growPx on every side (edges count as inside). */
export function rectContainsPoint(r: Rect, x: number, y: number, growPx = 0): boolean {
  return x >= r.x - growPx && x <= r.x + r.width + growPx && y >= r.y - growPx && y <= r.y + r.height + growPx;
}

/** True when the two rectangles share some area; touching edges do not count. */
export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function intersectionArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * The share (0 to 1) of rectangle a's area that lies inside the rectangles in
 * `within`. Overlaps between those rectangles are counted once, by splitting
 * a on every edge they have and testing each cell's centre.
 */
export function overlapShare(a: Rect, within: readonly Rect[]): number {
  const area = a.width * a.height;
  if (!(area > 0)) return 0;
  const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const xs = new Set<number>([a.x, a.x + a.width]);
  const ys = new Set<number>([a.y, a.y + a.height]);
  for (const r of within) {
    if (intersectionArea(a, r) === 0) continue;
    xs.add(clip(r.x, a.x, a.x + a.width)).add(clip(r.x + r.width, a.x, a.x + a.width));
    ys.add(clip(r.y, a.y, a.y + a.height)).add(clip(r.y + r.height, a.y, a.y + a.height));
  }
  const sx = [...xs].sort((p, q) => p - q);
  const sy = [...ys].sort((p, q) => p - q);
  let covered = 0;
  for (let i = 0; i + 1 < sx.length; i++) {
    for (let j = 0; j + 1 < sy.length; j++) {
      const cx = (sx[i] + sx[i + 1]) / 2;
      const cy = (sy[j] + sy[j + 1]) / 2;
      if (within.some((r) => cx > r.x && cx < r.x + r.width && cy > r.y && cy < r.y + r.height)) {
        covered += (sx[i + 1] - sx[i]) * (sy[j + 1] - sy[j]);
      }
    }
  }
  return covered / area;
}
