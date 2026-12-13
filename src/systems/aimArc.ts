export interface Point {
  x: number;
  y: number;
}

export interface AimArcShape {
  /** Height of the arc's peak as a fraction of the throw distance. */
  bulgeRatio: number;
  /** The arc's peak never lifts more than this, px. */
  maxBulgePx: number;
}


/**
 * The quadratic's control point. A quadratic peaks at half its control offset,
 * so the offset is twice the wanted peak. The peak is held to a quarter of the
 * distance, which keeps the control point (and so the whole curve) from
 * reaching past either end along the throw direction, whichever way it points.
 */
function controlPoint(start: Point, end: Point, shape: AimArcShape): Point {
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  const peak = Math.min(shape.maxBulgePx, distance * shape.bulgeRatio, distance / 4);
  return { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 - peak * 2 };
}

/** The point a fraction t (0 at the player, 1 at the aim point) along the arc. */
export function aimArcPoint(start: Point, end: Point, t: number, shape: AimArcShape): Point {
  const c = controlPoint(start, end, shape);
  const u = 1 - t;
  return {
    x: u * u * start.x + 2 * u * t * c.x + t * t * end.x,
    y: u * u * start.y + 2 * u * t * c.y + t * t * end.y,
  };
}
