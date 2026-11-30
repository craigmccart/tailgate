/**
 * When a static grain sheet jumps to a new pattern. A step of 0 (or less)
 * means the grain is fixed: generated once and never re-rolled, so it has no
 * temporal flicker at all. Shared by the field feed static and the hijack
 * multiplexer grain. Pure, so it can be tested without Phaser.
 */
export function grainStep(
  nowMs: number,
  nextAtMs: number,
  stepMs: number
): { reroll: boolean; nextAtMs: number } {
  if (stepMs <= 0 || nowMs < nextAtMs) {
    return { reroll: false, nextAtMs };
  }
  return { reroll: true, nextAtMs: nowMs + stepMs };
}
