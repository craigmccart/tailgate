/**
 * The shape of the throw aim line, kept free of Phaser so it can be tested.
 * The line is a short dotted arc: a quadratic curve from the player to the aim
 * point whose middle lifts up the screen a little, like a lob seen from above.
 * The lift grows with distance up to a cap, and it is always small enough that
 * the curve stays between the player and the aim point: it never overshoots.
 */

export interface Point {
  x: number;
  y: number;
}

export interface AimArcShape {
  /** Distance between dots, measured along the arc, px. */
  dotSpacingPx: number;
  /** Height of the arc's peak as a fraction of the throw distance. */
  bulgeRatio: number;
  /** The arc's peak never lifts more than this, px. */
  maxBulgePx: number;
}

export interface ReticleSizes {
  /** Reticle radius when the aim point is inside throw range, px. */
  reticleRadiusPx: number;
  /** Reticle radius while the aim is clamped at maximum range, px. */
  reticleClampedRadiusPx: number;
}

/** How many straight pieces the arc is measured in when spacing the dots. */
const SAMPLES = 48;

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

/**
 * The dots of the aim line, evenly spaced along the arc from the player
 * outwards. The last dot stops at least half a spacing short of the aim point,
 * so the dots never crowd or pass the reticle.
 */
export function aimArcDots(start: Point, end: Point, shape: AimArcShape): Point[] {
  if (shape.dotSpacingPx <= 0 || (start.x === end.x && start.y === end.y)) {
    return [];
  }
  const samples: Point[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i <= SAMPLES; i++) {
    const p = aimArcPoint(start, end, i / SAMPLES, shape);
    if (i > 0) {
      const prev = samples[i - 1];
      total += Math.hypot(p.x - prev.x, p.y - prev.y);
    }
    samples.push(p);
    lengths.push(total);
  }

  const dots: Point[] = [];
  let seg = 1;
  for (let s = shape.dotSpacingPx; s <= total - shape.dotSpacingPx / 2; s += shape.dotSpacingPx) {
    while (seg < SAMPLES && lengths[seg] < s) {
      seg += 1;
    }
    const a = samples[seg - 1];
    const b = samples[seg];
    const span = lengths[seg] - lengths[seg - 1];
    const f = span > 0 ? (s - lengths[seg - 1]) / span : 0;
    dots.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
  }
  return dots;
}

/** The reticle stays small while the aim is pinned at maximum range. */
export function reticleRadius(clamped: boolean, sizes: ReticleSizes): number {
  return clamped ? sizes.reticleClampedRadiusPx : sizes.reticleRadiusPx;
}
