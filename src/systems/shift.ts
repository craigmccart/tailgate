import { DOORS } from '../config/doors';

export type Shift = 'smokers' | 'shutter';

/** Both the physical door and the people using it read the same clock. */
export function openTimeLeft(shift: Shift, now: number, lockdown: boolean): number {
  if (shift === 'smokers' && lockdown) return 0;
  const { openForMs, closedForMs, phaseMs } = DOORS[shift];
  const period = openForMs + closedForMs;
  const t = (now + phaseMs) % period;
  return t < closedForMs ? 0 : period - t;
}

export function nextOpeningMs(shift: Shift, now: number): number {
  const { openForMs, closedForMs, phaseMs } = DOORS[shift];
  const t = (now + phaseMs) % (openForMs + closedForMs);
  return Math.max(0, closedForMs - t);
}

/** Head back before closing. If sealed out, stay on the safe side until it opens. */
export function shiftStop(remainingMs: number, returnMs: number, outside: boolean): 0 | 1 {
  if (!remainingMs) return outside ? 1 : 0;
  return remainingMs > returnMs ? 1 : 0;
}
