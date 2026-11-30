/**
 * How dark two stacked vignette sheets read together at the corners. The feed
 * vignette is a neutral base sheet with the alert-tinted sheet laid over it,
 * both normal blended, so their opacities combine like this. Pure, so the
 * config can be checked against it in a test.
 */
export function stackedAlpha(baseAlpha: number, topAlpha: number): number {
  return 1 - (1 - baseAlpha) * (1 - topAlpha);
}
