// Pure logic for the guard stuck watchdog (Phase 20). No Phaser import, so it
// runs under Vitest's node environment. Guard feeds it one sample per frame
// and acts on the verdict: a fresh search on a stuck window, and giving up on
// the destination after a run of them.

/** The parts of an Arcade body the watchdog reads. Phaser's Body fits this. */
export interface TravelBody {
  /** Where the body is now, after every physics step this frame. */
  readonly position: { readonly x: number; readonly y: number };
  /** Where the body was at the start of this frame, before any physics step. */
  readonly prevFrame: { readonly x: number; readonly y: number };
}

/**
 * How far the body really travelled this frame, in pixels.
 *
 * Arcade runs a fixed 60 Hz physics step, so a long frame runs several steps
 * to catch up, and deltaX()/deltaY() report only the last of them. At 20 fps
 * that is a third of the real travel, which sits under progressFraction and
 * made the watchdog strike a guard that was walking normally. Measuring from
 * the start of the frame counts every step, whatever the frame rate.
 *
 * It also counts collision separation, which deltaX()/deltaY() never see. A
 * guard pinned head-on against a wall at 60 fps used to report its full
 * intended step and was never judged stuck; now its real travel is zero, so it
 * is struck and gives up after strikesBeforeGiveUp windows (ruling W-1). On
 * open floor at a steady 60 fps the two readings are the same.
 */
export function frameTravelPx(body: TravelBody): number {
  return Math.hypot(body.position.x - body.prevFrame.x, body.position.y - body.prevFrame.y);
}

/** The running progress sample. Reused in place, so a frame costs nothing. */
export interface ProgressWindow {
  /** When this window opened, ms on the scene clock, or 0 before the first frame. */
  fromMs: number;
  /** Real travel so far this window, pixels. */
  movedPx: number;
  /** Travel the commanded speed should have produced so far, pixels. */
  expectedPx: number;
}

/** The watchdog's tuning, from NAVIGATION.stuck. */
export interface StuckTuning {
  windowMs: number;
  minExpectedPx: number;
  progressFraction: number;
}

/**
 * sampling: the window is still open. idle: the guard was not really trying to
 * move. progress: it moved well enough. stuck: it was trying and did not.
 */
export type ProgressVerdict = 'sampling' | 'idle' | 'progress' | 'stuck';

export function createProgressWindow(): ProgressWindow {
  return { fromMs: 0, movedPx: 0, expectedPx: 0 };
}

/**
 * Adds one frame to the window and, once the window is long enough, judges it
 * and starts the next one.
 */
export function sampleProgress(
  window: ProgressWindow,
  nowMs: number,
  movedPx: number,
  expectedPx: number,
  tuning: StuckTuning
): ProgressVerdict {
  if (window.fromMs === 0) {
    window.fromMs = nowMs;
  }
  window.movedPx += movedPx;
  window.expectedPx += expectedPx;
  if (nowMs - window.fromMs < tuning.windowMs) {
    return 'sampling';
  }

  const expected = window.expectedPx;
  const moved = window.movedPx;
  window.fromMs = nowMs;
  window.movedPx = 0;
  window.expectedPx = 0;
  if (expected < tuning.minExpectedPx) {
    return 'idle'; // standing still on purpose is not being stuck
  }
  return moved >= expected * tuning.progressFraction ? 'progress' : 'stuck';
}
