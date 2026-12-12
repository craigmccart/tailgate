/**
 * Phase 24 leg rate (P24-5): which sheet a character shows and which frame of
 * it, worked out from the distance it actually travelled. Pure, so it is
 * tested in node; the entities feed it each update and draw what it returns.
 *
 * The walk or run choice comes from the character's intent (`wantsRun`), never
 * from a speed threshold. On a 180 Hz display with a 60 Hz physics step the
 * smoothed speed swings about 7 percent either side of the true speed, and a
 * cautious investigation (143 px/s) overlaps an assist-mode chase
 * (148.5 px/s), so no threshold could separate them without flicker.
 */

export type Gait = 'idle' | 'walk' | 'run';

export interface GaitConfig {
  /** Below this smoothed speed a character counts as stopping. */
  idleBelowPxPerSec: number;
  /** Time constant of the speed smoothing. */
  speedSmoothingMs: number;
  /** How long the speed must stay low before the idle sheet shows. */
  idleAfterMs: number;
  /** Distance covered by one full walk loop. */
  walkPxPerLoop: number;
  /** Distance covered by one full run loop. */
  runPxPerLoop: number;
  /** Idle sheet playback rate. */
  idleFps: number;
  /** More travel than this in one update is a teleport, not movement. */
  maxTravelPerUpdatePx: number;
}

export interface WalkState {
  speedPxPerSec: number;
  gait: Gait;
  /** Position in the leg loop, 0 to 1, shared by walk and run. */
  phase: number;
  /** How long the smoothed speed has stayed below the idle threshold. */
  slowMs: number;
  /** Time spent idle, drives the idle sheet. */
  idleMs: number;
}

export function initialWalkState(): WalkState {
  return { speedPxPerSec: 0, gait: 'idle', phase: 0, slowMs: 0, idleMs: 0 };
}

export function stepWalk(
  state: WalkState,
  travelledPx: number,
  dtMs: number,
  wantsRun: boolean,
  cfg: GaitConfig
): WalkState {
  // A checkpoint restore, restart or body.reset jumps the body: start afresh
  // rather than read the jump as a sprint.
  if (travelledPx > cfg.maxTravelPerUpdatePx) return initialWalkState();
  if (dtMs <= 0) return state;

  const instant = travelledPx / (dtMs / 1000);
  const blend = 1 - Math.exp(-dtMs / cfg.speedSmoothingMs);
  const speedPxPerSec = state.speedPxPerSec + (instant - state.speedPxPerSec) * blend;

  const slow = speedPxPerSec < cfg.idleBelowPxPerSec;
  const slowMs = slow ? state.slowMs + dtMs : 0;
  const goesIdle = slow && (state.gait === 'idle' || slowMs >= cfg.idleAfterMs);

  if (goesIdle) {
    const idleMs = state.gait === 'idle' ? state.idleMs + dtMs : 0;
    return { speedPxPerSec, gait: 'idle', phase: state.phase, slowMs, idleMs };
  }

  const gait: Gait = wantsRun ? 'run' : 'walk';
  const pxPerLoop = gait === 'run' ? cfg.runPxPerLoop : cfg.walkPxPerLoop;
  const advanced = state.phase + travelledPx / pxPerLoop;
  const phase = advanced - Math.floor(advanced);
  return { speedPxPerSec, gait, phase, slowMs, idleMs: 0 };
}

export function walkFrameIndex(state: WalkState, frames: number, cfg: GaitConfig): number {
  if (frames <= 0) return 0;
  if (state.gait === 'idle') {
    return Math.floor((state.idleMs / 1000) * cfg.idleFps) % frames;
  }
  return Math.min(frames - 1, Math.floor(state.phase * frames));
}
