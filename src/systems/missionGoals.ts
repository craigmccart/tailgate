import { OBJECTIVES } from '../config/objectives';
import { segmentBlocked, type Rect } from './occlusion';
import type { ObjectivePoint } from '../world/BuildingMap';

type Position = { x: number; y: number };
export type Exit = Position & { width?: number; height?: number };

// Keep the HUD and the hold action in sync. Furniture does not hide a photo.
export function inReach(from: Position, to: Position & { kind?: string }, walls: readonly Rect[] = []): boolean {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  if (to.kind !== 'photo') return distance <= OBJECTIVES.interactRangePx;
  return distance <= OBJECTIVES.photoRangePx && !segmentBlocked(from.x, from.y, to.x, to.y, walls);
}

/** A solid vehicle can be approached from any side. Other sites use a return point. */
export function atExit(exit: Exit, x: number, y: number, range: number): boolean {
  const dx = Math.max(exit.x - x, 0, x - exit.x - (exit.width ?? 0));
  const dy = Math.max(exit.y - y, 0, y - exit.y - (exit.height ?? 0));
  return Math.hypot(dx, dy) <= range;
}

type Mission = { planted: boolean; photographed: readonly string[] };

/** The HUD and exit share the same requirements. Count each mapped finding once. */
export function missionGoals(points: readonly ObjectivePoint[], required: number, mission: Mission, player: Position) {
  const photos = points.filter(p => p.kind === 'photo');
  const pending = photos.filter(p => !mission.photographed.includes(p.id));
  const done = photos.length - pending.length;
  const ready = mission.planted && done >= required;
  const distance = (p: Position) => Math.hypot(p.x - player.x, p.y - player.y);
  const target = !mission.planted ? points.find(p => p.kind === 'plant')
    : ready ? undefined : pending.sort((a, b) => distance(a) - distance(b))[0];
  return { ready, target, evidence: { done, total: photos.length, required } };
}

export function photoSubject(id: string): string {
  return id === 'workstation' ? 'UNLOCKED SCREEN' : 'PASSWORD NOTE';
}
