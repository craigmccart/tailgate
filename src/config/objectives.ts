/**
 * Objective and mission tuning for Phase 4. How long the holds take, how close
 * you must stand, and how the report clock reads. Craig tunes the mission feel
 * here without touching scene code.
 */
export const OBJECTIVES = {
  /** How close, in pixels, the player must be to an objective to interact. */
  interactRangePx: 48,

  /** A photo can be taken from the aisle behind the desk chair. */
  photoRangePx: 92,
  scanRangePx: 92,
  parcelRangePx: 60,
  scanHoldMs: 1500,
  parcelHoldMs: 1000,

  /** Planting the rogue device on rack 4: hold this long, uninterrupted. */
  plantHoldMs: 3000,

  /** Photographing a secondary objective: hold this long. */
  photoHoldMs: 1000,

  /** How close to the van counts as exfil once the device is planted. */
  exfilRangePx: 90,

  /**
   * The in-fiction clock the Engagement Report uses. The mission "starts" at
   * this time of day and findings are stamped with start + elapsed play time.
   * Phase 22: the engagement now runs after hours, so the clock starts in the
   * evening (it was 09:31) and a long run wraps past midnight.
   */
  reportClockStart: { hour: 18, minute: 40 },
} as const;
