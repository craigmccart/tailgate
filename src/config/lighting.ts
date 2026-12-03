/**
 * Lighting tuning for Phase 5, the atmosphere pass. Two separable concerns live
 * here as plain numbers so Craig retunes without touching code:
 *  - how dark each room reads and how much cover darkness gives from guards,
 *  - the accessibility floor that keeps the game readable.
 *
 * Accessibility note (non-negotiable): darkness-as-cover is analytic, it never
 * hides the game from the human player. A soft aura always lights the player and
 * nearby walls, and visibilityFloorGlobal is a hard minimum brightness. Raise
 * that value if low-contrast scenes are hard to parse.
 */

import { PALETTE_HEX } from './palette';

/** Per-zone base analytic light level, 0 (pitch black) to 1 (fully lit). */
export const AMBIENT_LIGHT: Record<string, number> = {
  // Building C
  carPark: 0.55, // exterior, moonlit-ish, fairly readable
  reception: 0.45,
  office: 0.3, // dim; real light comes from the desk pools
  kitchen: 0.4,
  maintenance: 0.3,
  loadingDock: 0.35, // base low; the flood pool makes it harsh-bright
  securityOffice: 0.45,
  serverRoom: 0.12, // near-dark; only the rack LED pools light it
  // Data centre (carPark shared). Darker overall: this site trusts its CCTV.
  lobby: 0.4,
  noc: 0.35,
  plantRoom: 0.22,
  loadingBay: 0.32,
  corridor: 0.2,
  hallA: 0.13,
  hallB: 0.13,
  cage: 0.11,
  // Warehouse (carPark shared). Industrial bright-ish; people are the threat.
  whBreak: 0.38,
  whLobby: 0.4,
  whDock: 0.32,
  whFloor: 0.25,
  whOffice: 0.3,
  whCage: 0.18,
};

/** Light level outside every zone rectangle. */
export const AMBIENT_FALLBACK = 0.4;

export const LIGHTING = {
  /** Global minimum brightness for the HUMAN player. 0 allows pitch black, 1 removes darkness. */
  visibilityFloorGlobal: 0.28,
  /** Soft readability aura around the player. Render only, NEVER counted for detection. */
  playerAuraRadiusPx: 150,
  playerAuraStrength: 0.9,
  /**
   * Darkness-as-cover: the guard suspicion fill multiplier at pitch black. 1
   * removes the darkness advantage; lower means darkness hides you more.
   */
  concealmentFloor: 0.35,
  /** Per-kind light pool peak brightness (0..1) and reach (px). */
  pool: { intensity: 0.9, radiusPx: 140 },
  flood: { intensity: 1.0, radiusPx: 250 },
  rack: { intensity: 0.85, radiusPx: 70 },
  /** How much light the guard's own sightline adds where it can see. */
  guardTorchIntensity: 0.75,
  /**
   * Extra darkness drawn past every edge of the screen, in screen pixels. The
   * veil is placed a moment before the camera finishes moving each frame, so
   * without this spare edge a bright strip would flash along the side you are
   * walking towards. Render only, never counted for detection.
   */
  veilMarginPx: 48,
  /**
   * Phase 23: each lamp is drawn once into its own small picture with the wall
   * shadows already in it, so the light you see stops at walls and closed
   * doors. Render only, never counted for detection.
   *  - texelPx: world pixels per pixel of that picture. Lower is crisper
   *    shadow edges but slower to draw when a door moves; 2 looks smooth.
   *  - crossfadeMs: when a door near a lamp opens or shuts, how long the old
   *    shadows take to melt into the new ones, so the light never jumps.
   */
  bake: { texelPx: 2, crossfadeMs: 300 },
  /**
   * Phase 23: how each guard's torch looks on screen. The beam fills the
   * guard's vision cone, stops at walls and closed doors, and fades to nothing
   * at full range. Render only, never counted for detection.
   *  - intensity: how bright the beam is at the guard, 0 to 1. 0.525 matches
   *    the old round glow, so the beam is as bright as before.
   *  - edgeFeatherDeg: how many degrees past each side of the guard's cone the
   *    beam's soft edge reaches as it fades to nothing. The cone itself stays
   *    at full strength, because guards count full torch light there. 0 gives
   *    hard edges; larger is softer.
   *  - turnEaseMs: how quickly a guard's torch beam swings round when the
   *    guard turns, in milliseconds. 0 snaps it round at once. Only the beam
   *    on screen swings; what the guard sees, and the vision cone drawn over
   *    it, turn at once as before.
   */
  torchBeam: { intensity: 0.525, edgeFeatherDeg: 8, turnEaseMs: 120 },
  /**
   * Phase 23: the little LED glow on each server rack, drawn above the darkness
   * so it shines in the dark. Amber or white, never red. Render only.
   *  - radiusPx: how far the glow spreads from the LED.
   *  - alpha: how strong it is, 0 to 1.
   *  - depth: draw order. 25 is the darkness, 26 the vision cones, so 25.5 sits between.
   */
  rackGlow: { radiusPx: 9, alpha: 0.6, depth: 25.5 },
  /**
   * Phase 23 spike: Phaser's Light2D "surface" lighting, behind a developer-only
   * key (K). It is OFF in shipped builds until Phase 24's normal maps give it
   * something to do; with flat surfaces it only repeats the veil and leaks
   * through walls. It exists now to measure its frame cost.
   *  - ambient: the base colour surfaces get where no light reaches.
   *  - intensityScale: multiplies each light's own strength. 1 matches the data.
   *  - shipToPlayers: whether production builds load the normal maps Light2D
   *    needs. False until Phase 24's Light2D gate (Task 17) decides it; the
   *    development build always loads them.
   */
  surfaceLight: { ambient: PALETTE_HEX.text, intensityScale: 1, shipToPlayers: false },
} as const;
