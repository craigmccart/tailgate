import { describe, expect, it } from 'vitest';
import { velocityFromDisplacement } from '../audio/audioPolicy';
import { DETECTION } from '../config/detection';
import { FixedStepBody, OPEN, type Wall } from './fixedStepBody.testSupport';
import { createStepVelocity, sampleStepVelocity } from './physicsVelocity';

const HEAD_ON: Wall = { blocksX: true, blocksY: false };
const SPEEDS = [DETECTION.speed.patrol, DETECTION.speed.investigate, DETECTION.speed.chase];

/** Speed read on every frame of one second of play, after a second to settle. */
function readings(
  fps: number,
  speed: number,
  wall: Wall,
  read: 'legacy' | 'shipped'
): number[] {
  const body = new FixedStepBody(speed, 0, wall);
  const reading = createStepVelocity();
  const frameMs = 1000 / fps;
  const out: number[] = [];
  for (let frame = 0; frame < 2 * fps; frame += 1) {
    body.frame(frameMs);
    const v =
      read === 'legacy'
        ? velocityFromDisplacement(body.deltaX(), body.deltaY(), frameMs)
        : sampleStepVelocity(reading, body, body.stepsLastFrame, body.stepMs / 1000);
    if (frame >= fps) {
      out.push(Math.hypot(v.x, v.y));
    }
  }
  return out;
}

describe('ruling W-2 evidence: the legacy audio velocity reading', () => {
  // What BuildingScene used to feed audio and the noise ring: the last 60 Hz
  // physics step divided by the whole frame.
  it.each([
    [20, 1 / 3],
    [60, 1],
    [180, 3],
  ])('reads %i fps walking at %f times the real speed', (fps, factor) => {
    for (const speed of SPEEDS) {
      for (const v of readings(fps, speed, OPEN, 'legacy')) {
        expect(v).toBeCloseTo(speed * factor, 6);
      }
    }
  });

  it.each([
    [60, 1],
    [180, 3],
  ])('reads a body pinned head-on at %i fps as moving (%f times its speed)', (fps, factor) => {
    for (const v of readings(fps, DETECTION.speed.patrol, HEAD_ON, 'legacy')) {
      expect(v).toBeCloseTo(DETECTION.speed.patrol * factor, 6);
    }
  });
});

describe('sampleStepVelocity', () => {
  const FPS = [15, 20, 30, 45, 60, 75, 90, 120, 144, 165, 180, 240];

  it.each(FPS)('reads the real walking speed on every frame at %i fps', (fps) => {
    for (const speed of SPEEDS) {
      const values = readings(fps, speed, OPEN, 'shipped');
      expect(values.length).toBe(fps);
      for (const v of values) {
        expect(v).toBeCloseTo(speed, 6); // steady, and no zero frames between steps
      }
    }
  });

  it.each(FPS)('reads a body pinned head-on as still at %i fps', (fps) => {
    for (const v of readings(fps, DETECTION.speed.chase, HEAD_ON, 'shipped')) {
      expect(v).toBe(0);
    }
  });

  it('reads a body sliding along a wall at its real sliding speed', () => {
    for (const fps of FPS) {
      const body = new FixedStepBody(70 * Math.SQRT1_2, 70 * Math.SQRT1_2, HEAD_ON);
      const reading = createStepVelocity();
      for (let frame = 0; frame < 2 * fps; frame += 1) {
        body.frame(1000 / fps);
        sampleStepVelocity(reading, body, body.stepsLastFrame, body.stepMs / 1000);
        if (frame >= fps) {
          expect(reading.x).toBe(0);
          expect(reading.y).toBeCloseTo(70 * Math.SQRT1_2, 6);
        }
      }
    }
  });

  it('holds the last reading on a frame where no physics step ran', () => {
    const reading = createStepVelocity();
    const body = { position: { x: 10, y: 0 }, prevFrame: { x: 9, y: 0 } };
    sampleStepVelocity(reading, body, 1, 1 / 60);
    expect(reading).toEqual({ x: 60, y: 0 });
    const still = { position: { x: 10, y: 0 }, prevFrame: { x: 10, y: 0 } };
    expect(sampleStepVelocity(reading, still, 0, 1 / 60)).toEqual({ x: 60, y: 0 });
  });

  it('drops to zero on the first step after the body stops', () => {
    const reading = { x: 60, y: 0 };
    const still = { position: { x: 10, y: 0 }, prevFrame: { x: 10, y: 0 } };
    expect(sampleStepVelocity(reading, still, 1, 1 / 60)).toEqual({ x: 0, y: 0 });
  });
});
