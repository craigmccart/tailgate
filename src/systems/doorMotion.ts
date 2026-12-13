import { DOORS } from '../config/doors';
import type { DoorKind } from '../world/BuildingMap';

export const DOOR_MOTION = { badge: 220, smokers: 340, shutter: 520 } as const;

/** Preserve the current position if a badge reopens a closing door. */
export function advanceDoor(kind: DoorKind, start: number, open: boolean, dt: number, animate: boolean): number {
  if (!animate) return open ? 1 : 0;
  const delta = Math.max(0, dt) / DOOR_MOTION[kind];
  return Math.min(1, Math.max(0, start + (open ? delta : -delta)));
}

export function easeDoor(t: number): number {
  return t * t * (3 - 2 * t);
}

/** A returning guard can finish crossing, but cannot hold the door indefinitely. */
export function holdForCrossing(
  now: number, scheduledOpen: boolean, crossing: boolean, previousDeadline: number | undefined
): number | undefined {
  if (scheduledOpen || !crossing) return undefined;
  return previousDeadline ?? now + DOORS.crossingGraceMs;
}
