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
  const target = map.objectives.find(o => o.kind === 'plant') ?? centre;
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

export function bearingTo(from: Position, to: Position & { kind?: string }, walls: readonly Rect[] = []): string {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (inReach(from, to, walls)) return 'IN REACH';
  const directions = ['EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST', 'NORTH', 'NORTH-EAST'];
  return 'HEAD ' + directions[(Math.round(Math.atan2(dy, dx) * 4 / Math.PI) + 8) % 8];
}
