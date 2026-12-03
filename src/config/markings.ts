import { PALETTE_HEX } from './palette';

/**
 * Phase 24: the code-drawn UK markings layer (P24-11). Every number Craig might
 * tune lives here (G10); the geometry is in `src/world/markings.ts`.
 *
 * Colour rules (G3): the yellow is worn and desaturated so it can never be
 * mistaken for the HUD's clearance amber, the white is a worn grey-white, and
 * alarm red appears nowhere.
 */
export const MARKINGS = {
  colours: {
    /** Worn, desaturated line yellow. */
    yellow: 0xa8995a,
    /** Worn grey-white paint. */
    white: 0xb4b8b9,
    /** Hazard stripe black and grate slots. */
    black: 0x16181b,
    /** Cable channel cover. */
    cable: 0x2b2f35,
    /** Cable channel edge. */
    cableEdge: 0x4a5058,
    /** Door frames, kerb faces and grate rims. */
    frame: 0x6b737b,
    /** Drain and vent grates. */
    grate: 0x1e2126,
    /** Top of a kerb stone. */
    kerbTop: 0x8d9296,
    signBlue: 0x2c5a85,
    signGreen: 0x2e7350,
    signGrey: 0x5b636b,
    signText: PALETTE_HEX.text,
  },
  alpha: {
    /** Painted lines and paint-like covers. */
    paint: 0.55,
    /** Hatched areas. */
    hatch: 0.5,
    /** Raised trim: kerbs, frames, signs. */
    trim: 0.9,
    /** Drains and vents. */
    grate: 0.8,
  },
  line: {
    bayPx: 2,
    doubleYellowPx: 1.5,
    doubleYellowGapPx: 2,
    walkwayPx: 3,
    securityPx: 2,
    hatchSpacingPx: 10,
    hazardBandPx: 8,
    framePx: 2,
  },
  text: {
    baySizePx: 10,
    signSizePx: 9,
    /** Width of one IBM Plex Mono character at the sign size, for sizing signs. */
    charPx: 6,
    padPx: 4,
    signHeightPx: 14,
  },
  /** Legacy flat sprite sizes, from today's texture px times 2 times the map scale. */
  legacy: {
    kerbLengthPerScale: 128,
    kerbThicknessPx: 8,
    cableLengthPerScale: 128,
    cableThicknessPx: 10,
    drainPerScale: 128,
    ventWidthPerScale: 140,
    ventHeightPerScale: 70,
    signWidthPerScale: 140,
  },
  /** Both below the lighting veil at 25: floor paint just above the route cues, trim above the walls. */
  depth: {
    floor: 3.5,
    trim: 11.5,
  },
} as const;
