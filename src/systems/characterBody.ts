import {
  CHARACTER_BODIES,
  STAFF_BODY_RADIUS_OVERRIDES,
  type CharacterKey,
} from '../config/characters';

/**
 * A character's body and drawn shadow in world pixels. The radius is gameplay
 * (G1) and never comes from the art; the shadow is presentation (P24-16).
 */
export interface CharacterBodySpec {
  bodyRadiusPx: number;
  shadow: { widthPx: number; heightPx: number; offsetYPx: number };
}

/**
 * The arcade circle for a sprite drawn at `displayScale`: Phaser takes the
 * radius and offsets in frame pixels, so the world radius is divided by the
 * scale and the circle is centred in the frame.
 */
export function bodyCircle(
  worldRadiusPx: number,
  displayScale: number,
  frameWidth: number,
  frameHeight: number
): { radius: number; offsetX: number; offsetY: number } {
  const radius = worldRadiusPx / displayScale;
  return { radius, offsetX: frameWidth / 2 - radius, offsetY: frameHeight / 2 - radius };
}

function isCharacterKey(key: string): key is CharacterKey {
  return Object.prototype.hasOwnProperty.call(CHARACTER_BODIES, key);
}

/** The body spec for a texture key. Unknown keys get staff_b's body. */
export function characterBodyFor(key: string): CharacterBodySpec {
  return isCharacterKey(key) ? CHARACTER_BODIES[key] : CHARACTER_BODIES.staff_b;
}

/** A staff member's world body radius: an override by id, else their sprite's. */
export function staffBodyRadiusPx(def: { id: string; sprite: string }): number {
  const override = Object.prototype.hasOwnProperty.call(STAFF_BODY_RADIUS_OVERRIDES, def.id)
    ? STAFF_BODY_RADIUS_OVERRIDES[def.id]
    : undefined;
  return override ?? characterBodyFor(def.sprite).bodyRadiusPx;
}
