// Test support only, never imported by the game. A faithful stand-in for one
// Arcade body in Phaser 3.90, shared by the stuck watchdog and physics
// velocity tests. Read node_modules/phaser/src/physics/arcade/Body.js and
// World.js before changing it.

import type { TravelBody } from './stuckWatchdog';

/** Which axes a static collider stops the body on. */
export interface Wall {
  readonly blocksX: boolean;
  readonly blocksY: boolean;
}

export const OPEN: Wall = { blocksX: false, blocksY: false };

// A stand-in for one Arcade body in Phaser 3.90's default fixed-step world
// (fps 60, fixedStep true), colliding with a static group the way the walls in
// BuildingScene do. It copies the parts of World.update, World.step,
// Body.preUpdate, Body.update and ProcessX/ProcessY that decide what deltaX(),
// position and prevFrame report:
// - preUpdate runs once per game frame and sets prev and prevFrame to position;
// - each physics step sets prev to position, adds velocity * step to position
//   and sets _dx = position - prev, so deltaX() is the LAST step only;
// - after the move, the collider separates the body from a static wall: the
//   position is pushed back, the velocity on that axis is set to zero (bounce
//   0, so the full-impact velocity is 0), and _dx is NOT updated. A body pinned
//   head-on therefore reports its full intended step from deltaX while its real
//   travel is zero;
// - a long frame runs several steps to catch up. Only the first starts with
//   the velocity the game asked for; the wall has zeroed the blocked axis for
//   the rest, so their _dx on that axis is 0;
// - a frame with no step (above 60 fps) leaves _dx as it was, so deltaX()
//   repeats the previous step;
// - the game sets the velocity again every frame (Guard.act, after the
//   watchdog has read this frame's travel).
export class FixedStepBody implements TravelBody {
  readonly position = { x: 0, y: 0 };
  readonly prevFrame = { x: 0, y: 0 };
  private readonly velocity = { x: 0, y: 0 };
  private dx = 0;
  private dy = 0;
  private elapsedMs = 0;
  readonly stepMs = 1000 / 60;
  /** Physics steps that ran in the last frame, as World.stepsLastFrame reports. */
  stepsLastFrame = 0;

  constructor(
    private readonly vx: number,
    private readonly vy: number,
    private readonly wall: Wall = OPEN
  ) {}

  /** One game frame of dtMs. */
  frame(dtMs: number): void {
    // The game's velocity write from the end of the previous frame.
    this.velocity.x = this.vx;
    this.velocity.y = this.vy;
    this.elapsedMs += dtMs;
    this.prevFrame.x = this.position.x;
    this.prevFrame.y = this.position.y;
    this.stepsLastFrame = 0;
    while (this.elapsedMs >= this.stepMs) {
      this.elapsedMs -= this.stepMs;
      this.step();
      this.stepsLastFrame += 1;
    }
  }

  private step(): void {
    const stepSec = this.stepMs / 1000;
    const prevX = this.position.x;
    const prevY = this.position.y;
    this.position.x += this.velocity.x * stepSec;
    this.position.y += this.velocity.y * stepSec;
    this.dx = this.position.x - prevX;
    this.dy = this.position.y - prevY;
    // Separation from the static wall: position back, velocity zeroed, _dx kept.
    if (this.wall.blocksX && this.position.x !== prevX) {
      this.position.x = prevX;
      this.velocity.x = 0;
    }
    if (this.wall.blocksY && this.position.y !== prevY) {
      this.position.y = prevY;
      this.velocity.y = 0;
    }
  }

  deltaX(): number {
    return this.dx;
  }
  deltaY(): number {
    return this.dy;
  }
}
