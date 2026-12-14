import { OBJECTIVES } from '../config/objectives';
import { segmentBlocked, type Rect } from './occlusion';
import type { ObjectivePoint } from '../world/BuildingMap';

type Position = { x: number; y: number };
export type Exit = Position & { width?: number; height?: number };

// Keep the HUD and the hold action in sync. Furniture does not hide a photo.
export function inReach(from: Position, to: Position & { kind?: string; rangePx?: number }, walls: readonly Rect[] = []): boolean {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const range = to.kind === 'photo' ? OBJECTIVES.photoRangePx
    : to.kind === 'scan' ? OBJECTIVES.scanRangePx
      : to.kind === 'collect' || to.kind === 'deliver' ? OBJECTIVES.parcelRangePx
        : to.rangePx ?? OBJECTIVES.interactRangePx;
  return distance <= range && !segmentBlocked(from.x, from.y, to.x, to.y, walls);
}

/** A solid vehicle can be approached from any side. Other sites use a return point. */
export function atExit(exit: Exit, x: number, y: number, range: number): boolean {
  const dx = Math.max(exit.x - x, 0, x - exit.x - (exit.width ?? 0));
  const dy = Math.max(exit.y - y, 0, y - exit.y - (exit.height ?? 0));
  return Math.hypot(dx, dy) <= range;
}

type Mission = { planted: boolean; photographed: readonly string[]; completedActions?: readonly string[] };

export function availableActions(points: readonly ObjectivePoint[], mission: Mission) {
  if (mission.planted) return [];
  const pending = points.filter(p => p.kind !== 'photo' && !mission.completedActions?.includes(p.id));
  const awaitingCollection = pending.some(p => p.kind === 'collect');
  return pending.filter(p => p.kind !== 'deliver' || !awaitingCollection);
}

/** The HUD, world label and hold prompt describe the same action. */
export function actionFor(point: ObjectivePoint) {
  switch (point.kind) {
    case 'scan': return { verb: 'SCAN ' + point.id.toUpperCase(), progress: 'SCANNING TAG',
      detail: 'CUSTOMER RACKS IN THE HOSTING CAGE', ms: OBJECTIVES.scanHoldMs };
    case 'collect': return { verb: 'COLLECT TEST PARCEL', progress: 'COLLECTING PARCEL',
      detail: 'SECURE CAGE', ms: OBJECTIVES.parcelHoldMs };
    case 'deliver': return { verb: 'DELIVER TO ' + point.id.toUpperCase(), progress: 'LOGGING DELIVERY',
      detail: 'DISPATCH   /   CARRYING TEST PARCEL', ms: OBJECTIVES.parcelHoldMs };
    case 'plant': return { verb: 'INSTALL NETWORK PROBE', progress: 'INSTALLING PROBE',
      detail: '', ms: OBJECTIVES.plantHoldMs };
    default: return { verb: 'PHOTOGRAPH ' + photoSubject(point.id), progress: 'PHOTOGRAPHING',
      detail: '', ms: OBJECTIVES.photoHoldMs };
  }
}

/** The HUD and exit share the same requirements. Count each mapped finding once. */
export function missionGoals(points: readonly ObjectivePoint[], required: number, mission: Mission, player: Position) {
  const photos = points.filter(p => p.kind === 'photo');
  const pending = photos.filter(p => !mission.photographed.includes(p.id));
  const done = photos.length - pending.length;
  const ready = mission.planted && done >= required;
  const distance = (p: Position) => Math.hypot(p.x - player.x, p.y - player.y);
  const actions = availableActions(points, mission);
  const choices = mission.planted ? pending : actions;
  const target = ready ? undefined : choices.sort((a, b) => distance(a) - distance(b))[0];
  return { ready, target, actionCount: points.length - photos.length, evidence: { done, total: photos.length, required } };
}

export function photoSubject(id: string): string {
  return id === 'workstation' ? 'UNLOCKED SCREEN' : 'PASSWORD NOTE';
}
