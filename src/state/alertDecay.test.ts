import { beforeEach, describe, expect, it } from 'vitest';
import { DETECTION } from '../config/detection';
import { decayAlert, getMission, lockdownRemainingMs, raiseAlert, resetMission, touchAlert } from './mission';

/**
 * The alert ladder has to be able to come back down. Phase 20 playtest: a
 * permanent lockdown quietly removed the camera hijack for the rest of the
 * engagement, because the security console refuses to serve at lockdown. These
 * guard the stand-down path so nobody restores the dead end by accident.
 */
const { level1DecayMs: LEVEL_1_DECAY_MS, level2DecayMs: LEVEL_2_DECAY_MS } = DETECTION.alert;

describe('building alert decay', () => {
  beforeEach(() => {
    resetMission('building-c');
  });

  it('steps down to cautious when the sweep ends', () => {
    raiseAlert(0);
    raiseAlert(0);
    expect(getMission().alertLevel).toBe(2);

    decayAlert(LEVEL_2_DECAY_MS, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);

    expect(getMission().alertLevel).toBe(1);
  });

  it('holds lockdown while the sweep is running', () => {
    raiseAlert(0);
    raiseAlert(0);

    decayAlert(LEVEL_2_DECAY_MS - 1, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);

    expect(getMission().alertLevel).toBe(2);
  });

  it('does not drop two levels in one step', () => {
    raiseAlert(0);
    raiseAlert(0);

    // Long enough to satisfy both thresholds at once. Standing down restarts
    // the clock, so the site lands on cautious and has to wait again.
    decayAlert(LEVEL_2_DECAY_MS * 10, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);

    expect(getMission().alertLevel).toBe(1);
  });

  it('decays cautious to calm after its own quiet period', () => {
    raiseAlert(0);
    expect(getMission().alertLevel).toBe(1);

    decayAlert(LEVEL_1_DECAY_MS, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);

    expect(getMission().alertLevel).toBe(0);
  });

  it('keeps one 30 second deadline through repeated alarms and an alert guard', () => {
    raiseAlert(0);
    raiseAlert(5000);
    expect(lockdownRemainingMs(5000, LEVEL_2_DECAY_MS)).toBe(30000);
    for (let now = 6000; now < 35000; now += 1000) {
      touchAlert(now);
      raiseAlert(now);
      decayAlert(now, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);
      expect(lockdownRemainingMs(now, LEVEL_2_DECAY_MS)).toBe(35000 - now);
    }
    decayAlert(35000, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);
    expect(getMission().alertLevel).toBe(1);
    expect(lockdownRemainingMs(35000, LEVEL_2_DECAY_MS)).toBe(0);
  });

  it('allows a separate lockdown after the first sweep ends', () => {
    raiseAlert(0);
    raiseAlert(0);
    decayAlert(LEVEL_2_DECAY_MS, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);
    raiseAlert(40000);
    expect(lockdownRemainingMs(41000, LEVEL_2_DECAY_MS)).toBe(LEVEL_2_DECAY_MS - 1000);
  });

  it('still delays the return to calm during an active pursuit', () => {
    raiseAlert(0);
    touchAlert(50000);
    decayAlert(LEVEL_1_DECAY_MS, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);
    expect(getMission().alertLevel).toBe(1);
    decayAlert(50000 + LEVEL_1_DECAY_MS, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);
    expect(getMission().alertLevel).toBe(0);
  });

  it('leaves a calm site alone', () => {
    decayAlert(LEVEL_2_DECAY_MS * 10, LEVEL_1_DECAY_MS, LEVEL_2_DECAY_MS);

    expect(getMission().alertLevel).toBe(0);
  });
});
