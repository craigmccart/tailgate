import { rayDistanceToRects, type Rect } from './occlusion';
import type { Point } from './aimArc';

/** Sweep the entire segment so a slow frame cannot skip over a thin door. */
export function coinLanding(from: Point, to: Point, solids: readonly Rect[]): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!length) return { x: from.x, y: from.y };
  const hit = rayDistanceToRects(from.x, from.y, dx / length, dy / length, solids, length + 0.001);
  if (hit > length) return { x: to.x, y: to.y };
  const t = Math.max(0, hit - 3) / length;
  return { x: from.x + dx * t, y: from.y + dy * t };
}

export function coinResponse(count: number): string {
  if (!count) return 'COIN LANDED   /   NO GUARD REACTED';
  return count === 1 ? 'A GUARD HEARD THE COIN' : count + ' GUARDS HEARD THE COIN';
}
