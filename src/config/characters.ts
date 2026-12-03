import type { CharacterBodySpec } from '../systems/characterBody';
import type { GaitConfig } from '../systems/walkCycle';

/** Texture keys that have a body spec. */
export type CharacterKey = 'player' | 'guard' | 'staff_a' | 'staff_b' | 'staff_hivis';

/**
 * Character bodies in world pixels (Phase 24). These are today's values,
 * derived from the Phase 23 frames (player 35 px wide, guard and staff_b 36,
 * staff_a 33) at display scale 0.62: radius 0.34 of the frame width, shadow
 * width 0.78, height 0.34 and offset 0.30.
 *
 * The body radius is gameplay (G1): it must not change when the art does. The
 * shadow is presentation (P24-16) and may be retuned to suit the rendered
 * sprite.
 */
export const CHARACTER_BODIES: Readonly<Record<CharacterKey, CharacterBodySpec>> = {
  player: { bodyRadiusPx: 7.378, shadow: { widthPx: 16.926, heightPx: 7.378, offsetYPx: 6.51 } },
  guard: { bodyRadiusPx: 7.5888, shadow: { widthPx: 17.4096, heightPx: 7.5888, offsetYPx: 6.696 } },
  staff_a: { bodyRadiusPx: 6.9564, shadow: { widthPx: 15.9588, heightPx: 6.9564, offsetYPx: 6.138 } },
  staff_b: { bodyRadiusPx: 7.5888, shadow: { widthPx: 17.4096, heightPx: 7.5888, offsetYPx: 6.696 } },
  staff_hivis: {
    bodyRadiusPx: 7.5888,
    shadow: { widthPx: 17.4096, heightPx: 7.5888, offsetYPx: 6.696 },
  },
};

/** Per staff id body radius, world pixels, where a person differs from their sprite's. */
export const STAFF_BODY_RADIUS_OVERRIDES: Readonly<Record<string, number>> = {};

/** Leg-rate tuning for `src/systems/walkCycle.ts` (P24-5). */
export const CHARACTER_GAIT: GaitConfig = {
  idleBelowPxPerSec: 4,
  speedSmoothingMs: 80,
  idleAfterMs: 120,
  walkPxPerLoop: 64,
  runPxPerLoop: 96,
  idleFps: 6,
  maxTravelPerUpdatePx: 48,
};
