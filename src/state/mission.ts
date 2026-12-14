/**
 * Mission state that must survive a detain (which restarts the scene): the
 * building alert level, the checkpoint, and objective completion. Module-level
 * singleton like runStats. resetMission() starts a fresh engagement.
 *
 * Checkpoints per GAME_DESIGN: one on first entering the building, one
 * immediately after the last primary action. A detain restarts at the last
 * checkpoint with the alert state preserved.
 */

export interface Checkpoint {
  x: number;
  y: number;
  /** Bolts the player had when the checkpoint was set. */
  bolts: number;
  /** Where this is, for the DETAINED banner, e.g. "SMOKERS DOOR". */
  label: string;
}

interface MissionState {
  /** The contract this engagement belongs to, so a checkpoint set in one
   * building can never be resumed in another. Null before the first launch. */
  levelId: string | null;
  /** Building alert level: 0 calm, 1 cautious, 2 lockdown. */
  alertLevel: number;
  /** Start of this lockdown sweep or the latest trouble while cautious. */
  alertTimerStartedAt: number;
  /** The last checkpoint, or null to start at the van. */
  checkpoint: Checkpoint | null;
  /** Completed site actions survive a detention, including a parcel in hand. */
  completedActions: string[];
  /** Legacy completion flag used by checkpoints and the report on every site. */
  planted: boolean;
  /** Ids of photographed secondary objectives. */
  photographed: string[];
  /** Console loop charges spent this engagement. Survives a detain restart. */
  hijackChargesUsed: number;
  /** The hi-vis disguise: worn once picked up, blown once a guard reaches
   * ALERT while it is worn. Both survive a detain restart. */
  disguise: { worn: boolean; blown: boolean };
}

function freshMission(levelId: string | null): MissionState {
  return {
    levelId,
    alertLevel: 0,
    alertTimerStartedAt: 0,
    checkpoint: null,
    planted: false,
    completedActions: [],
    photographed: [],
    hijackChargesUsed: 0,
    disguise: { worn: false, blown: false },
  };
}

let state: MissionState = freshMission(null);

export function getMission(): Readonly<MissionState> {
  return state;
}

export function setCheckpoint(cp: Checkpoint): void {
  state.checkpoint = cp;
}

export function recordAction(id: string): void {
  if (!state.completedActions.includes(id)) state.completedActions.push(id);
}

export function setPlanted(): void {
  state.planted = true;
}

/** Spends one console loop charge. The caller checks availability first. */
export function useHijackCharge(): void {
  state.hijackChargesUsed += 1;
}

/** Puts the hi-vis on. There is no taking it off in v2. */
export function wearDisguise(): void {
  state.disguise.worn = true;
}

/** Burns the disguise for the rest of the run (a guard went ALERT on it). */
export function blowDisguise(): void {
  state.disguise.blown = true;
}

export function addPhotographed(id: string): void {
  if (!state.photographed.includes(id)) {
    state.photographed.push(id);
  }
}

/** Raises the alert one level (radio event). Level 2 is the ceiling. */
export function raiseAlert(nowMs: number): number {
  if (state.alertLevel === 2) return state.alertLevel;
  state.alertLevel++;
  state.alertTimerStartedAt = nowMs;
  return state.alertLevel;
}

// A pursuit delays the return to calm, but cannot keep the console locked.
export function touchAlert(nowMs: number): void {
  if (state.alertLevel === 1) state.alertTimerStartedAt = nowMs;
}

export function lockdownRemainingMs(nowMs: number, durationMs: number): number {
  if (state.alertLevel !== 2) return 0;
  return Math.max(0, durationMs - Math.max(0, nowMs - state.alertTimerStartedAt));
}

/** End the timed sweep first. Cautious then needs its own quiet period. */
export function decayAlert(nowMs: number, level1DecayMs: number, level2DecayMs: number): void {
  if (state.alertLevel === 2 && lockdownRemainingMs(nowMs, level2DecayMs) === 0) {
    state.alertLevel = 1;
    state.alertTimerStartedAt = nowMs;
    return;
  }
  if (state.alertLevel === 1 && nowMs - state.alertTimerStartedAt >= level1DecayMs) {
    state.alertLevel = 0;
  }
}

export function resetMission(levelId: string | null = null): void {
  state = freshMission(levelId);
}
