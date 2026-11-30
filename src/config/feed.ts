/**
 * Security-feed atmosphere: the quiet suggestion that gameplay is being watched
 * on the building's own cameras, plus the slow breathe on the building's
 * lights. Presentation only, no gameplay maths, so every number here is safe
 * for Craig to retune by feel. The full closed-circuit look (scanlines, roll
 * bar, amber tube cast) stays exclusive to the multiplexer in config/art.ts:
 * this is the whisper of that language, never the shout.
 *
 * Comfort note (non-negotiable): nothing here flashes. Every looping
 * modulation has a period well past 2.5 seconds and an amplitude small enough
 * to read as "the building is alive" rather than as movement. A change of
 * alert level eases over about a second, which is gentler than a cut.
 * Readability beats atmosphere: if a value here makes the floor harder to
 * parse, the value is wrong.
 */
export const FEED = {
  /**
   * Draw order for the whole treatment. Above the lighting veil (25) and every
   * actor, and well below the screen-edge chevrons (998), the HUD text
   * (999-1000) and the DETAINED banner (1999+): the picture gets treated, the
   * readouts never do.
   */
  depth: 900,

  /**
   * The soft corner vignette, like a lens that has seen a few years of
   * service. Two sheets: a soft neutral base that never changes, and the
   * alert-tinted sheet laid over it, which keeps its job as the alert cue.
   * The base is always underneath, at every alert level.
   *
   * Feel-pass completion: the alert sheet's alphas were lowered when the base
   * arrived so the two together read about as dark as the single sheet did
   * (calm about 0.2, cautious about 0.22, lockdown about 0.28 at the corners;
   * see stackedAlpha in systems/vignetteStack.ts).
   */
  vignette: {
    /** Opacity of the neutral base sheet at the corners, at every alert level. */
    baseAlpha: 0.1,
    /** Colour of the base sheet: the identity near-black, no alert hue. */
    baseTint: 0x0e1116,
    /**
     * Alert-sheet opacity at the corners while the site is calm. Phase 22
     * evening value 0.2 as a single sheet; 0.11 over the base.
     */
    calmAlpha: 0.11,
    /** Alert-sheet opacity at cautious (0.22 single sheet; 0.13 over the base). */
    cautiousAlpha: 0.13,
    /** Alert-sheet opacity at lockdown (0.28 single sheet; 0.2 over the base). */
    lockdownAlpha: 0.2,
    /**
     * Vignette colour per alert level. Calm is the near-black base. Cautious is
     * that base nudged towards clearance amber, so the edges warm without ever
     * reading as a light source. Lockdown is the base nudged towards alarm red:
     * red is honest here, the player really is in trouble.
     */
    calmTint: 0x0e1116,
    cautiousTint: 0x3a2a10,
    lockdownTint: 0x40120f,
    /**
     * How long a change of alert level takes to settle, ms. About a second on
     * purpose: slower than a cut, far too slow to register as a flash.
     */
    easeMs: 900,
    /**
     * The lockdown edge pulse: a slow swell on the vignette opacity, plus and
     * minus this much over one period. The period sits above the 2.5s comfort
     * floor and the amplitude is smaller than one level-to-level step, so it
     * reads as breathing rather than as blinking.
     */
    pulseAlpha: 0.02,
    pulsePeriodMs: 3200,
  },

  /** Very faint static: the tell that this picture came down a wire. */
  grain: {
    /** Opacity of the noise sheet. Under the multiplexer's own 0.06 on purpose. */
    alpha: 0.04,
    /**
     * How often the noise pattern jumps, ms. 0 means a fixed grain: the
     * pattern is generated once and never re-rolled, so there is no temporal
     * flicker at all. That is the default, because the spec's comfort rule
     * (grain static per frame, never read as flicker) was never signed off
     * for the old stepped static. Any other value re-rolls the pattern that
     * often; it was 150 before the feel-pass completion. If it is ever turned
     * back on, never set it below 120.
     */
    stepMs: 0,
    /** Edge of the generated noise tile, px. */
    tilePx: 64,
  },

  /**
   * A faint cool cast over the picture: a flat sheet of this blue-grey laid
   * over everything at low strength, as a normal blend. It nudges every
   * colour a few percent towards it, so the picture reads cooler and the
   * blacks lift very slightly. It is not a darkening layer: the only part of
   * the treatment that darkens is the vignette, at the corners. Against the
   * cooler picture every clearance-amber accent reads warmer by contrast,
   * which is the whole trick. This is a lens, not an accent colour, and the
   * identity palette owns the accents.
   *
   * Phase 22 evening values (was 0x8296ab at 0.035): a slightly bluer, a
   * touch stronger cast for the after-hours picture, so the amber HUD reads
   * warmer still.
   */
  cast: {
    colour: 0x6f86a8,
    alpha: 0.06,
  },

  /**
   * The building's lights are on, not painted on. Each static light gets a tiny
   * intensity swell with its own phase, so no two are ever in step. Purely what
   * the human sees: LightModel, and therefore what a guard can spot through
   * darkness, never sees any of this.
   */
  lights: {
    /** Room pools and the loading-dock flood. */
    pool: {
      /** Intensity swing as a fraction: 0.03 is plus and minus 3 per cent. */
      amplitude: 0.03,
      /** One breath takes somewhere in this range, picked per light. */
      minPeriodMs: 3000,
      maxPeriodMs: 6000,
    },
    /** Server rack LEDs: the same tiny swing, a touch quicker, like kit working. */
    rack: {
      amplitude: 0.035,
      minPeriodMs: 2600,
      maxPeriodMs: 4200,
    },
  },
} as const;
