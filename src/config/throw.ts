/**
 * Distraction-throw tuning. The player carries a few bolts and lobs one to make
 * a noise the guard investigates, pulling it off patrol. Aim is by mouse
 * (keyboard) or the right stick (gamepad); see the scene for the bindings.
 */
export const THROW = {
  /** Bolts available per run. Refills to this on every restart. */
  boltCount: 3,

  /** How far a bolt can be thrown, in pixels. Aim beyond this is clamped. */
  maxRangePx: 340,

  /** How fast the thrown bolt travels to its landing spot, pixels per second. */
  boltSpeedPxPerSec: 720,

  /**
   * How far the landing noise carries to guards, in pixels. A guard within this
   * radius of the landing spot is pulled to investigate it.
   *
   * Phase 20 playtest: bolts read as redundant. The main cause was that guards
   * could not path around walls to a noise, fixed separately, but the reach
   * was also tight enough that most throws simply landed out of earshot with
   * no way for the player to know. Widened, and every landing now draws a ring
   * at exactly this radius so the reach is visible rather than guesswork.
   */
  noiseRadiusPx: 300,

  /**
   * How long the landing ring takes to expand to noiseRadiusPx, ms. Slower
   * than a footstep ring because it is much wider: it should read as one sound
   * travelling out, not a flash. Nothing about this ring is a detection input.
   */
  noiseRingLifeMs: 900,

  /** Gamepad right-stick push below this is ignored when aiming. */
  aimDeadzone: 0.25,

  /** Time for an idle aim trace to disappear after its active window, in milliseconds. */
  aimFadeMs: 150,

  /** Time mouse aim remains readable after the pointer stops moving, in milliseconds. */
  mouseAimHoldMs: 650,

  /**
   * The aim line: a short dotted arc from the player to the aim point, lifting
   * a little up the screen in the middle like a lob seen from above, with a
   * reticle on the aim point. Presentation only: the bolt still flies straight
   * and ignores walls, exactly as before. Colours are palette names, so the
   * line can never drift off the identity palette.
   */
  aimLine: {
    /** Gap between dots, measured along the arc, px. Was 18 as a straight line. */
    dotSpacingPx: 18,
    /** Dot radius, px. */
    dotRadiusPx: 1.6,
    /** Dot opacity at full aim visibility. */
    dotAlpha: 0.48,
    /** Dot colour, by palette name. */
    dotColour: 'text',
    /** How high the arc's middle lifts, as a fraction of the throw distance. */
    bulgeRatio: 0.08,
    /** The arc's middle never lifts more than this, px. */
    maxBulgePx: 22,
    /** Reticle radius when the aim point is inside throw range, px. */
    reticleRadiusPx: 3,
    /**
     * Reticle radius while the mouse aim is pinned at maxRangePx, px: the
     * pointer is past where a bolt can reach, so the landing point is only a
     * suggestion. Right-stick aim is never clamped (it sets direction only and
     * full range is a real landing point), so it keeps the full-size reticle.
     */
    reticleClampedRadiusPx: 1.6,
    /** Reticle opacity at full aim visibility. */
    reticleAlpha: 0.85,
    /** Reticle colour, by palette name. */
    reticleColour: 'amber',
  },
} as const;
