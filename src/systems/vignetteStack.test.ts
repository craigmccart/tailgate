import { describe, expect, it } from 'vitest';
import { FEED } from '../config/feed';
import { stackedAlpha } from './vignetteStack';

describe('stackedAlpha', () => {
  it('is the top alone when the base is clear', () => {
    expect(stackedAlpha(0, 0.3)).toBeCloseTo(0.3);
  });
  it('is the base alone when the top is clear', () => {
    expect(stackedAlpha(0.12, 0)).toBeCloseTo(0.12);
  });
  it('combines two layers like normal alpha blending', () => {
    expect(stackedAlpha(0.5, 0.5)).toBeCloseTo(0.75);
  });
});

describe('the vignette base layer', () => {
  const v = FEED.vignette;
  it('is present and soft', () => {
    expect(v.baseAlpha).toBeGreaterThan(0);
    expect(v.baseAlpha).toBeLessThanOrEqual(0.2);
  });
  it('is neutral: no alert hue in its tint', () => {
    const r = (v.baseTint >> 16) & 0xff;
    const g = (v.baseTint >> 8) & 0xff;
    const b = v.baseTint & 0xff;
    expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThanOrEqual(12);
  });
  it('keeps the calm corners about as dark as before the base existed', () => {
    expect(stackedAlpha(v.baseAlpha, v.calmAlpha)).toBeCloseTo(0.2, 1);
  });
  it('leaves each alert level darker than the one below it', () => {
    const calm = stackedAlpha(v.baseAlpha, v.calmAlpha);
    const cautious = stackedAlpha(v.baseAlpha, v.cautiousAlpha);
    const lockdown = stackedAlpha(v.baseAlpha, v.lockdownAlpha);
    expect(cautious).toBeGreaterThan(calm);
    expect(lockdown).toBeGreaterThan(cautious);
  });
});
