/**
 * How the red DETAINED wash comes on. It is a sudden full-screen colour
 * change, so it sits behind the screen-shake setting with the DETAINED camera
 * flash: with that off there is no wash at all. With it on, the wash is a
 * solid sheet (fill alpha 1) whose object alpha eases up from nothing, so it
 * always arrives as a swell, never a snap. Pure, so it can be tested.
 */
export interface DetainedWashConfig {
  /** Peak opacity of the wash. */
  vignetteAlpha: number;
  /** How long the wash takes to ease in, ms. */
  vignetteFadeMs: number;
}

export interface DetainedWashPlan {
  fillAlpha: number;
  fromAlpha: number;
  toAlpha: number;
  durationMs: number;
}

/** The shortest ease allowed, ms, whatever the config says: never a snap. */
const MIN_FADE_MS = 100;

export function detainedWashPlan(
  screenShake: boolean,
  cfg: DetainedWashConfig
): DetainedWashPlan | null {
  if (!screenShake) {
    return null;
  }
  return {
    fillAlpha: 1,
    fromAlpha: 0,
    toAlpha: cfg.vignetteAlpha,
    durationMs: Math.max(MIN_FADE_MS, cfg.vignetteFadeMs),
  };
}
