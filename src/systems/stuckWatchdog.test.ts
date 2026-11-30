import { describe, expect, it } from 'vitest';
import { DETECTION } from '../config/detection';
import { NAVIGATION } from '../config/navigation';
import {
  createProgressWindow,
  frameTravelPx,
  sampleProgress,
  type ProgressVerdict,
  type TravelBody,
} from './stuckWatchdog';

// A stand-in for one Arcade body in Phaser 3.90's default fixed-step world
// (fps 60, fixedStep true). It copies the parts of World.update, Body.preUpdate
// and Body.update that decide what deltaX(), position and prevFrame report:
// - preUpdate runs once per game frame and sets prev and prevFrame to position;
// - each physics step sets prev to position, moves, and sets _dx to the move,
//   so deltaX() is the LAST step only;
// - a long frame runs several steps to catch up on the accumulated time.
class FixedStepBody implements TravelBody {
  readonly position = { x: 0, y: 0 };
  readonly prevFrame = { x: 0, y: 0 };
  private dx = 0;
  private dy = 0;
  private elapsedMs = 0;
  private readonly stepMs = 1000 / 60;

  constructor(
    private readonly vx: number,
    private readonly vy: number
  ) {}

  /** One game frame of dtMs. blocked pins the body as a wall would. */
  frame(dtMs: number, blocked: boolean): void {
    this.elapsedMs += dtMs;
    this.prevFrame.x = this.position.x;
    this.prevFrame.y = this.position.y;
    while (this.elapsedMs >= this.stepMs) {
      this.elapsedMs -= this.stepMs;
      const stepSec = this.stepMs / 1000;
      this.dx = blocked ? 0 : this.vx * stepSec;
      this.dy = blocked ? 0 : this.vy * stepSec;
      this.position.x += this.dx;
      this.position.y += this.dy;
    }
  }

  deltaX(): number {
    return this.dx;
  }
  deltaY(): number {
    return this.dy;
  }
}

/** Runs the watchdog for durationMs of frames and returns every window verdict. */
function runWatchdog(
  frameMs: number | readonly number[],
  speed: number,
  blocked: boolean,
  durationMs = 4000
): ProgressVerdict[] {
  const body = new FixedStepBody(speed * Math.SQRT1_2, speed * Math.SQRT1_2);
  const window = createProgressWindow();
  const verdicts: ProgressVerdict[] = [];
  let now = 1000;
  let i = 0;
  while (now < 1000 + durationMs) {
    const dtMs = typeof frameMs === 'number' ? frameMs : frameMs[i % frameMs.length];
    i += 1;
    now += dtMs;
    body.frame(dtMs, blocked);
    const verdict = sampleProgress(
      window,
      now,
      frameTravelPx(body),
      (speed * dtMs) / 1000,
      NAVIGATION.stuck
    );
    if (verdict !== 'sampling') {
      verdicts.push(verdict);
    }
  }
  return verdicts;
}

const SPEEDS = [DETECTION.speed.patrol, DETECTION.speed.investigate, DETECTION.speed.chase];

describe('stuck watchdog frame-rate independence', () => {
  it.each([
    [20, 50],
    [15, 1000 / 15],
  ])('does not judge a guard making normal progress stuck at %i fps', (_fps, frameMs) => {
    for (const speed of SPEEDS) {
      const verdicts = runWatchdog(frameMs, speed, false);
      expect(verdicts.length).toBeGreaterThan(0);
      expect(verdicts).not.toContain('stuck');
    }
  });

  it('does not judge a moving guard stuck on a jittery 60 fps clock', () => {
    const verdicts = runWatchdog([16.2, 17.1, 16.4, 17.0, 16.6], DETECTION.speed.patrol, false);
    expect(verdicts).not.toContain('stuck');
  });

  it.each([
    [60, 1000 / 60],
    [20, 50],
  ])('still rescues a truly stuck guard at %i fps', (_fps, frameMs) => {
    for (const speed of SPEEDS) {
      const verdicts = runWatchdog(frameMs, speed, true);
      expect(verdicts.length).toBeGreaterThanOrEqual(NAVIGATION.stuck.strikesBeforeGiveUp);
      expect(verdicts.every((v) => v === 'stuck')).toBe(true);
    }
  });

  it('reads the same travel as the single physics step at a steady 60 fps', () => {
    const body = new FixedStepBody(70, 0);
    for (let i = 0; i < 10; i += 1) {
      body.frame(1000 / 60 + 1e-9, false);
      expect(frameTravelPx(body)).toBeCloseTo(Math.hypot(body.deltaX(), body.deltaY()), 9);
    }
  });
});

describe('sampleProgress', () => {
  const tuning = NAVIGATION.stuck;

  it('makes no judgement on a guard that was not trying to move', () => {
    const window = createProgressWindow();
    expect(sampleProgress(window, 1000, 0, 0, tuning)).toBe('sampling');
    expect(sampleProgress(window, 1000 + tuning.windowMs, 0, 1, tuning)).toBe('idle');
  });

  it('judges the window and starts a fresh one', () => {
    const window = createProgressWindow();
    sampleProgress(window, 1000, 0, 0, tuning);
    expect(sampleProgress(window, 1000 + tuning.windowMs, 20, 40, tuning)).toBe('progress');
    expect(window).toEqual({ fromMs: 1000 + tuning.windowMs, movedPx: 0, expectedPx: 0 });
    expect(sampleProgress(window, 1000 + 2 * tuning.windowMs, 10, 40, tuning)).toBe('stuck');
  });
});
