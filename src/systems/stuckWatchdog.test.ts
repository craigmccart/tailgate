import { describe, expect, it } from 'vitest';
import { DETECTION } from '../config/detection';
import { NAVIGATION } from '../config/navigation';
import {
  createProgressWindow,
  frameTravelPx,
  sampleProgress,
  type ProgressVerdict,
} from './stuckWatchdog';
import { FixedStepBody, OPEN, type Wall } from './fixedStepBody.testSupport';

/** How the watchdog reads one frame's travel from the body. */
type TravelReading = (body: FixedStepBody) => number;

/** The shipped reading: real travel since the start of the frame. */
const shippedReading: TravelReading = (body) => frameTravelPx(body);

/**
 * LEGACY READING, for comparison only. This is what Guard.trackProgress used
 * before the fix: the last physics step from deltaX()/deltaY(). It is kept here
 * to prove which tests actually cover the change; nothing ships it.
 */
const legacyReading: TravelReading = (body) => Math.hypot(body.deltaX(), body.deltaY());

type Heading = 'diagonal' | 'east';

/** Runs the watchdog for durationMs of frames and returns every window verdict. */
function runWatchdog(
  frameMs: number | readonly number[],
  speed: number,
  options: { wall?: Wall; heading?: Heading; reading?: TravelReading; durationMs?: number } = {}
): ProgressVerdict[] {
  const { wall = OPEN, heading = 'diagonal', reading = shippedReading, durationMs = 4000 } = options;
  const vx = heading === 'east' ? speed : speed * Math.SQRT1_2;
  const vy = heading === 'east' ? 0 : speed * Math.SQRT1_2;
  const body = new FixedStepBody(vx, vy, wall);
  const window = createProgressWindow();
  const verdicts: ProgressVerdict[] = [];
  let now = 1000;
  let i = 0;
  while (now < 1000 + durationMs) {
    const dtMs = typeof frameMs === 'number' ? frameMs : frameMs[i % frameMs.length];
    i += 1;
    now += dtMs;
    body.frame(dtMs);
    const verdict = sampleProgress(
      window,
      now,
      reading(body),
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

/** Head-on into a wall across the x axis. */
const HEAD_ON: Wall = { blocksX: true, blocksY: false };
/** Wedged into a corner: both axes stopped. */
const CORNER: Wall = { blocksX: true, blocksY: true };
/** Walking diagonally along a wall that stops x: slides at about 70 percent. */
const SLIDE: Wall = { blocksX: true, blocksY: false };

const allStuck = (verdicts: ProgressVerdict[]): boolean =>
  verdicts.length >= NAVIGATION.stuck.strikesBeforeGiveUp && verdicts.every((v) => v === 'stuck');

describe('FixedStepBody matches Phaser 3.90', () => {
  it('reports the full intended step from deltaX while pinned head-on at 60 fps', () => {
    const body = new FixedStepBody(DETECTION.speed.patrol, 0, HEAD_ON);
    body.frame(1000 / 60 + 1e-9);
    expect(body.deltaX()).toBeCloseTo(DETECTION.speed.patrol / 60, 9);
    expect(frameTravelPx(body)).toBe(0);
  });

  it('reports 0 from deltaX on the last of several steps while pinned', () => {
    const body = new FixedStepBody(DETECTION.speed.patrol, 0, HEAD_ON);
    body.frame(50 + 1e-9);
    expect(body.deltaX()).toBe(0);
    expect(frameTravelPx(body)).toBe(0);
  });

  it('repeats the previous step from deltaX on a frame with no physics step', () => {
    const body = new FixedStepBody(DETECTION.speed.patrol, 0);
    body.frame(1000 / 60 + 1e-9);
    const step = body.deltaX();
    body.frame(1000 / 180);
    expect(body.deltaX()).toBe(step);
    expect(frameTravelPx(body)).toBe(0);
  });
});

describe('stuck watchdog frame-rate independence', () => {
  it.each([
    [20, 50],
    [15, 1000 / 15],
  ])('does not judge a guard making normal progress stuck at %i fps', (_fps, frameMs) => {
    for (const speed of SPEEDS) {
      const verdicts = runWatchdog(frameMs, speed);
      expect(verdicts.length).toBeGreaterThan(0);
      expect(verdicts).not.toContain('stuck');
      // The bug this covers: the legacy reading strikes the same walking guard.
      expect(runWatchdog(frameMs, speed, { reading: legacyReading })).toContain('stuck');
    }
  });

  it('does not judge a guard sliding along a wall stuck at 25 fps', () => {
    for (const speed of SPEEDS) {
      expect(runWatchdog(40, speed, { wall: SLIDE })).not.toContain('stuck');
      expect(runWatchdog(40, speed, { wall: SLIDE, reading: legacyReading })).toContain('stuck');
    }
  });

  it('does not judge a moving guard stuck on a jittery 60 fps clock', () => {
    const verdicts = runWatchdog([16.2, 17.1, 16.4, 17.0, 16.6], DETECTION.speed.patrol);
    expect(verdicts).not.toContain('stuck');
  });

  it('does not judge a moving guard stuck at 180 fps', () => {
    for (const speed of SPEEDS) {
      expect(runWatchdog(1000 / 180, speed)).not.toContain('stuck');
      expect(runWatchdog(1000 / 180, speed, { wall: SLIDE })).not.toContain('stuck');
    }
  });

  it('reads the same travel as the single physics step on open floor at a steady 60 fps', () => {
    const body = new FixedStepBody(70, 0);
    for (let i = 0; i < 10; i += 1) {
      body.frame(1000 / 60 + 1e-9);
      expect(frameTravelPx(body)).toBeCloseTo(Math.hypot(body.deltaX(), body.deltaY()), 9);
    }
  });
});

describe('legacy misfire thresholds (GAME_DESIGN.md)', () => {
  // The frame rate below which the legacy reading struck a guard that was
  // moving normally. Free walking: one step in frameMs / 16.7 is under 0.35
  // below about 21 fps. Sliding along a wall keeps about 70 percent, so it
  // crosses 0.35 below about 30 fps.
  it.each([
    ['free walking', OPEN, 22, 20],
    ['sliding along a wall', SLIDE, 31, 29],
  ])('%s: legacy is fine at %i fps and misfires at %i fps', (_name, wall, okFps, badFps) => {
    for (const speed of SPEEDS) {
      expect(runWatchdog(1000 / okFps, speed, { wall, reading: legacyReading })).not.toContain(
        'stuck'
      );
      expect(runWatchdog(1000 / badFps, speed, { wall, reading: legacyReading })).toContain(
        'stuck'
      );
    }
  });
});

describe('ruling W-1: a guard pinned against geometry is rescued at every frame rate', () => {
  it('judges a guard pinned head-on at 60 fps stuck, where the legacy reading saw progress', () => {
    for (const speed of SPEEDS) {
      // Before: deltaX reports the full intended step, so the pinned guard
      // looked like it was walking and was never rescued.
      const legacy = runWatchdog(1000 / 60, speed, {
        wall: HEAD_ON,
        heading: 'east',
        reading: legacyReading,
      });
      expect(legacy.length).toBeGreaterThan(0);
      expect(legacy.every((v) => v === 'progress')).toBe(true);
      // Now: real travel is zero, so it is struck every window and gives up
      // after strikesBeforeGiveUp windows (about 1.2 s).
      expect(allStuck(runWatchdog(1000 / 60, speed, { wall: HEAD_ON, heading: 'east' }))).toBe(
        true
      );
    }
  });

  it.each([
    ['head-on, 60 fps', 1000 / 60, HEAD_ON, 'east'],
    ['in a corner, 60 fps', 1000 / 60, CORNER, 'diagonal'],
    ['head-on, 180 fps', 1000 / 180, HEAD_ON, 'east'],
    ['in a corner, 180 fps', 1000 / 180, CORNER, 'diagonal'],
  ] as const)(
    'rescues a stuck guard %s (the legacy reading did not)',
    (_name, frameMs, wall, heading) => {
      for (const speed of SPEEDS) {
        expect(allStuck(runWatchdog(frameMs, speed, { wall, heading }))).toBe(true);
        expect(
          allStuck(runWatchdog(frameMs, speed, { wall, heading, reading: legacyReading }))
        ).toBe(false);
      }
    }
  );

  // Regression guard, not part of the change: at 20 fps the last step of a
  // pinned frame already reported 0, so the legacy reading rescued this too.
  it.each([
    ['head-on', HEAD_ON, 'east'],
    ['in a corner', CORNER, 'diagonal'],
  ] as const)('still rescues a guard pinned %s at 20 fps', (_name, wall, heading) => {
    for (const speed of SPEEDS) {
      expect(allStuck(runWatchdog(50, speed, { wall, heading }))).toBe(true);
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
