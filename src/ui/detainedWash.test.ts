import { describe, expect, it } from 'vitest';
import { detainedWashPlan } from './detainedWash';

const cfg = { vignetteAlpha: 0.34, vignetteFadeMs: 400 };

describe('detainedWashPlan', () => {
  it('draws no wash when screen shake is off', () => {
    expect(detainedWashPlan(false, cfg)).toBeNull();
  });
  it('paints the wash at full fill so animating the object alpha shows it', () => {
    expect(detainedWashPlan(true, cfg)?.fillAlpha).toBe(1);
  });
  it('starts invisible and eases up to the configured peak', () => {
    const plan = detainedWashPlan(true, cfg);
    expect(plan?.fromAlpha).toBe(0);
    expect(plan?.toAlpha).toBe(0.34);
  });
  it('takes the configured time, so it never snaps on', () => {
    expect(detainedWashPlan(true, cfg)?.durationMs).toBe(400);
  });
  it('never snaps even if the duration is configured as 0', () => {
    expect(detainedWashPlan(true, { ...cfg, vignetteFadeMs: 0 })?.durationMs).toBeGreaterThan(0);
  });
});
