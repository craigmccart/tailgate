import { CHARACTER_BODIES } from '../config/characters';
import { DOORS } from '../config/doors';
import type { DoorRect, ZoneRect } from '../world/BuildingMap';
import type { NavPoint } from './NavGrid';
import { rectContains } from './occlusion';

interface Gate {
  rect: DoorRect;
  isOpen: boolean;
}

export function guardCrossing(guard: NavPoint, door: DoorRect): boolean {
  const radius = CHARACTER_BODIES.guard.bodyRadiusPx;
  const dx = Math.max(door.x - guard.x, 0, guard.x - door.x - door.width);
  const dy = Math.max(door.y - guard.y, 0, guard.y - door.y - door.height);
  return dx * dx + dy * dy < radius * radius;
}

/**
 * All three sites have a car park along the south wall. Derive the entrances
 * from that boundary so internal badge gates never attract an outside guard.
 * Stay with the nearest entrance instead of chasing each new opening.
 */
export function returnToSite(
  guard: NavPoint, zones: readonly ZoneRect[], doors: readonly Gate[], lockdown: boolean
): NavPoint | undefined {
  const outside = zones.find(z => z.exterior && rectContains(z, guard.x, guard.y));
  let nearest: Gate | undefined;
  let distance = Infinity;
  for (const door of doors) {
    const r = door.rect;
    const x = r.x + r.width / 2;
    const y = r.y + r.height;
    if (door.isOpen && guardCrossing(guard, r) &&
        zones.some(z => z.exterior && rectContains(z, x, y))) {
      return { x, y: r.y - DOORS.returnStandOffPx };
    }
    if (!outside || !rectContains(outside, x, y)) continue;
    if (lockdown && r.kind !== 'shutter') continue;
    const gap = Math.hypot(guard.x - x, guard.y - y);
    if (gap < distance) {
      distance = gap;
      nearest = door;
    }
  }
  if (!nearest) return undefined;
  const { rect, isOpen } = nearest;
  // The approach stays outside until the gap is close enough to use.
  const enter = isOpen && distance <= DOORS.returnStandOffPx * 2;
  return {
    x: rect.x + rect.width / 2,
    y: enter ? rect.y - DOORS.returnStandOffPx : rect.y + rect.height + DOORS.returnStandOffPx,
  };
}
