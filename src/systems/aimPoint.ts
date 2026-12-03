/**
 * Where the throw aim lands, and whether it is clamped. Pure, so it can be
 * tested without Phaser.
 *
 * "Clamped" means the player is pointing past where a bolt can reach, so the
 * reticle shrinks to say the landing point is only a suggestion. That only
 * applies to the mouse. The right stick sets direction only and always aims
 * at full range, which is a real landing point, so stick aim is never clamped
 * and keeps the full-size reticle.
 */
export interface AimPoint {
  x: number;
  y: number;
  clamped: boolean;
}

/** Stick aim: full range along the stick direction (dx, dy need not be unit length). */
export function stickAimPoint(
  px: number,
  py: number,
  dx: number,
  dy: number,
  maxRangePx: number
): AimPoint {
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: px, y: py, clamped: false };
  return { x: px + (dx / len) * maxRangePx, y: py + (dy / len) * maxRangePx, clamped: false };
}

/** Pointer aim: the pointer itself, pinned at max range if it is further away. */
export function pointerAimPoint(
  px: number,
  py: number,
  tx: number,
  ty: number,
  maxRangePx: number
): AimPoint {
  const dx = tx - px;
  const dy = ty - py;
  const len = Math.hypot(dx, dy);
  if (len > maxRangePx) {
    return { x: px + (dx / len) * maxRangePx, y: py + (dy / len) * maxRangePx, clamped: true };
  }
  return { x: tx, y: ty, clamped: false };
}
