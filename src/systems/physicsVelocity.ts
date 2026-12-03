// Pure logic for reading how fast an Arcade body really moved (ruling W-2).
// No Phaser import, so it runs under Vitest's node environment.
//
// The old reading, velocityFromDisplacement(body.deltaX(), body.deltaY(),
// frameMs), divided the LAST fixed 60 Hz physics step by the whole frame. At
// 20 fps a frame runs three steps, so it read a third of the real speed; at
// 180 fps two frames in three run no step and deltaX() repeats the previous
// one, so it read three times the real speed. It also never saw collision
// separation, so a body pinned against a wall at 60 fps read full speed.
//
// This reading divides the body's real travel this frame (position minus
// prevFrame, every step and every wall push included) by the physics time
// those steps simulated. On a frame where no step ran nothing moved, so it
// holds the last reading instead of dropping to zero and flickering.

import type { TravelBody } from './stuckWatchdog';

/** The last real velocity, pixels per second. Reused in place each frame. */
export interface StepVelocity {
  x: number;
  y: number;
}

export function createStepVelocity(): StepVelocity {
  return { x: 0, y: 0 };
}

/**
 * Updates the reading from one frame and returns it.
 *
 * @param body the body's position and start-of-frame position.
 * @param steps physics steps that ran this frame (World.stepsLastFrame).
 * @param stepSec simulated time per step, seconds (1 / World.fps).
 */
export function sampleStepVelocity(
  reading: StepVelocity,
  body: TravelBody,
  steps: number,
  stepSec: number
): StepVelocity {
  if (steps <= 0 || stepSec <= 0) {
    return reading; // no step ran: nothing moved, keep the last real speed
  }
  const simulatedSec = steps * stepSec;
  reading.x = (body.position.x - body.prevFrame.x) / simulatedSec;
  reading.y = (body.position.y - body.prevFrame.y) / simulatedSec;
  return reading;
}
