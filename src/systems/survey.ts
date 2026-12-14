import { inReach } from './missionGoals';
import type { Rect } from './occlusion';

export interface Position { x: number; y: number }
export interface SiteGeometry {
  widthInPixels: number;
  heightInPixels: number;
  spawn: Position;
  objectives: readonly (Position & {kind: string})[];
}
export const SURVEY_MS = 8500;

export function surveyCamera(map: SiteGeometry, progress: number, motion: boolean) {
  const centre = { x: map.widthInPixels / 2, y: map.heightInPixels / 2 };
  const target = map.objectives.find(o => o.kind !== 'photo') ?? centre;
  const fit = Math.min(916 / map.widthInPixels, 438 / map.heightInPixels);
  if (!motion) return { ...centre, zoom: fit };
  // Open on the job, pull out to show the whole site, settle beside the van.
  const start = progress < 0.5;
  const from = start ? { ...target, zoom: 0.96 } : { ...centre, zoom: fit };
  const to = start ? { ...centre, zoom: fit } : { ...map.spawn, zoom: 1.4 };
  const t = Math.min(1, Math.max(0, (progress - (start ? 0.06 : 0.57)) / 0.4));
  const blend = t * t * (3 - 2 * t);
  const mix = (a: number, b: number) => a + (b - a) * blend;
  return { x: mix(from.x, to.x), y: mix(from.y, to.y), zoom: mix(from.zoom, to.zoom) };
}

export function compassDirection(from: Position, to: Position): string {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const directions = ['EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST', 'NORTH', 'NORTH-EAST'];
  return directions[(Math.round(angle * 4 / Math.PI) + 8) % 8];
}

export function bearingTo(from: Position, to: Position & { kind?: string }, walls: readonly Rect[] = []): string {
  if (inReach(from, to, walls)) return 'IN REACH';
  return 'HEAD ' + compassDirection(from, to);
}

/** Keep the bearing visible beside the interaction state, even up close. */
export function objectiveBearing(from: Position, to: Position & { kind?: string }, walls: readonly Rect[]): string {
  const bearing = bearingTo(from, to, walls);
  if (Math.hypot(from.x - to.x, from.y - to.y) < 2) return bearing;
  const direction = compassDirection(from, to);
  const short = direction.split('-').map(part => part[0]).join('');
  return (bearing === 'IN REACH' ? bearing + '   ' + direction : bearing) + ' (' + short + ')';
}
