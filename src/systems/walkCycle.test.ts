import { describe, expect, it } from 'vitest';
import { ART } from '../config/art';
import { CHARACTER_BODIES, CHARACTER_GAIT } from '../config/characters';
import { DETECTION } from '../config/detection';
import { MOVEMENT } from '../config/movement';
import { initialWalkState, stepWalk, walkFrameIndex, type Gait } from './walkCycle';

/**
 * Drives the walk state at a display rate `hz` while the body only moves on
 * physics steps at `physicsHz`, which is what a 180 Hz display with a 60 Hz
 * physics step looks like to the per-frame update.
 */
const run = (speed: number, hz: number, ms: number, physicsHz = hz, wantsRun = false) => {
  let s = initialWalkState();
  const dt = 1000 / hz;
  let acc = 0;
  const gaits: Gait[] = [];
  // Count updates as integers: summing `t += dt` in floats runs one extra
  // update (1000 / 15 summed 15 times falls just short of 1000).
  const updates = Math.round(ms / dt);
  for (let i = 0; i < updates; i++) {
    acc += dt;
    let travelled = 0;
    if (acc >= 1000 / physicsHz - 1e-9) {
      travelled = (speed * acc) / 1000;
      acc = 0;
    }
    s = stepWalk(s, travelled, dt, wantsRun, CHARACTER_GAIT);
    gaits.push(s.gait);
  }
  return { s, gaits };
};

describe('walk cycle', () => {
  it('walks unless the character means to run', () => {
    expect(run(MOVEMENT.speeds.walk, 60, 1000).s.gait).toBe('walk');
    expect(run(MOVEMENT.speeds.run, 60, 1000, 60, true).s.gait).toBe('run');
  });

  it('keeps a cautious investigation on the walk sheet and an assist chase on the run sheet at 180 Hz', () => {
    const investigate = DETECTION.speed.investigate * DETECTION.alert.level1SpeedMult;
    const assistChase = DETECTION.speed.chase * DETECTION.assist.guardSpeedScale;
    const settle = Math.ceil(180 * 0.3);
    expect(run(investigate, 180, 2000, 60, false).gaits.slice(settle).every((g) => g === 'walk')).toBe(true);
    expect(run(assistChase, 180, 2000, 60, true).gaits.slice(settle).every((g) => g === 'run')).toBe(true);
  });

  it('does not moonwalk against a wall', () => {
    let s = run(130, 60, 1000).s;
    const phase = s.phase;
    for (let i = 0; i < 60; i++) s = stepWalk(s, 0, 1000 / 60, true, CHARACTER_GAIT);
    expect(s.gait).toBe('idle');
    expect(s.phase).toBe(phase);
  });

  it.each([60, 200])('does not moonwalk when the step bob rocks a body pinned on a wall at %i fps', (hz) => {
    // Seen in Chrome (Task 15): the walk bob scales the circle body by 4
    // percent, so a body pressed into a wall rocks about 0.3 px either side
    // at twice the step rate. At the run step rate that must still read idle.
    const amplitudePx = 0.04 * CHARACTER_BODIES.guard.bodyRadiusPx;
    const bobRadPerSec = 2 * ART.walk.stepRate.run;
    let s = run(130, hz, 1000).s;
    const dt = 1000 / hz;
    let x = 0;
    const gaits: Gait[] = [];
    for (let i = 1; i <= hz * 2; i++) {
      const next = amplitudePx * Math.sin((bobRadPerSec * i * dt) / 1000);
      s = stepWalk(s, Math.abs(next - x), dt, true, CHARACTER_GAIT);
      x = next;
      gaits.push(s.gait);
    }
    expect(gaits.slice(Math.ceil(hz * 0.5)).every((g) => g === 'idle')).toBe(true);
  });

  it('never flickers to idle on a 180 Hz display with a 60 Hz physics step', () => {
    const { gaits } = run(130, 180, 2000, 60);
    expect(gaits.slice(Math.ceil(180 * 0.3)).every((g) => g === 'walk')).toBe(true);
  });

  it('treats a teleport as a fresh start, not a run', () => {
    const s = stepWalk(
      run(130, 60, 1000).s,
      CHARACTER_GAIT.maxTravelPerUpdatePx + 1,
      1000 / 60,
      true,
      CHARACTER_GAIT
    );
    expect(s).toEqual(initialWalkState());
  });

  it.each([15, 60, 240])('cycles the legs at the same rate at %i fps', (hz) => {
    const expected = Math.floor(((130 / 64) % 1) * 16);
    expect(Math.abs(walkFrameIndex(run(130, hz, 1000).s, 16, CHARACTER_GAIT) - expected)).toBeLessThanOrEqual(1);
  });

  it('plays idle frames at the idle rate', () => {
    const s = { ...initialWalkState(), idleMs: 500 };
    expect(walkFrameIndex(s, 8, CHARACTER_GAIT)).toBe(3);
  });
});
