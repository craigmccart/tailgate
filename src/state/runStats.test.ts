import { beforeEach, describe, expect, it } from 'vitest';
import {
  getRunStats,
  recordBreakerThrown,
  recordCameraCover,
  recordFeedFrozen,
  resetRunStats,
} from './runStats';

describe('run stats recording for the controls page', () => {
  beforeEach(() => resetRunStats());

  it('starts a run with no breaker throws and no camera cover', () => {
    expect(getRunStats().breakerThrown).toBe(0);
    expect(getRunStats().cameraCover).toEqual({});
  });

  it('counts every breaker throw', () => {
    recordBreakerThrown();
    recordBreakerThrown();
    expect(getRunStats().breakerThrown).toBe(2);
  });

  it('records a crossed camera', () => {
    recordCameraCover('office', 'crossed');
    recordCameraCover('dock', 'crossed');
    expect(getRunStats().cameraCover).toEqual({ office: 'crossed', dock: 'crossed' });
  });

  it('lets noticed win over crossed and keeps it', () => {
    recordCameraCover('office', 'crossed');
    recordCameraCover('office', 'noticed');
    recordCameraCover('office', 'crossed');
    recordCameraCover('dock', 'noticed');
    recordCameraCover('dock', 'crossed');
    expect(getRunStats().cameraCover).toEqual({ office: 'noticed', dock: 'noticed' });
  });

  it('clears both on a fresh engagement', () => {
    recordBreakerThrown();
    recordCameraCover('office', 'noticed');
    resetRunStats();
    expect(getRunStats().breakerThrown).toBe(0);
    expect(getRunStats().cameraCover).toEqual({});
  });

  // Regression guard, not a red test: it already passes before this task.
  it('keeps the console loop derived from feedsFrozen, with no second counter', () => {
    recordFeedFrozen('office');
    expect(getRunStats().feedsFrozen).toEqual(['office']);
    expect(Object.keys(getRunStats())).not.toContain('consoleLoopsUsed');
  });
});
