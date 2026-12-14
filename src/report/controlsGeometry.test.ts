import { describe, expect, it } from 'vitest';
import dataCentreCameras from '../../public/data/data-centre/cameras.json';
import warehouseCameras from '../../public/data/warehouse/cameras.json';
import dataCentreMapRaw from '../../public/maps/data-centre.json?raw';
import warehouseMapRaw from '../../public/maps/warehouse.json?raw';
import { HIJACK } from '../config/hijack';
import { OBJECTIVES } from '../config/objectives';
import { segmentBlocked, type Rect } from '../systems/occlusion';
import { parseMapData } from '../world/mapData';

/**
 * Proves each "this badge door is the only way in" assumption behind the
 * controls schedules (ruling P25-7) against the wall data. An 8 px grid is
 * flood-filled from the player start. A cell is blocked only when its centre
 * lies inside a wall, or inside the one door under test; a cell that merely
 * overlaps a wall stays open. That is the lenient direction for an
 * unreachability proof, so rounding can never seal a real gap.
 */

const CELL_PX = 8;
/** A generous body margin added to every interaction range. */
const BODY_MARGIN_PX = 16;

const SITES = {
  'data-centre': { mapRaw: dataCentreMapRaw, cameras: dataCentreCameras as { console?: { x: number; y: number } } },
  warehouse: { mapRaw: warehouseMapRaw, cameras: warehouseCameras as { console?: { x: number; y: number } } },
} as const;

type SiteId = keyof typeof SITES;

interface RawObject {
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

function layerObjects(mapRaw: string, layer: string): RawObject[] {
  const map = JSON.parse(mapRaw) as { layers: { name: string; objects?: RawObject[] }[] };
  return map.layers.find((l) => l.name === layer)?.objects ?? [];
}

function namedObject(mapRaw: string, layer: string, name: string): RawObject {
  const found = layerObjects(mapRaw, layer).find((o) => o.name === name);
  if (!found) {
    throw new Error(`No "${name}" in the ${layer} layer`);
  }
  return found;
}

/** The evidence point: the cameras.json console, or an objective by name. */
function evidencePoint(site: SiteId, point: string): { x: number; y: number } {
  if (point === 'console') {
    const desk = SITES[site].cameras.console;
    if (!desk) {
      throw new Error(`${site} has no console`);
    }
    return desk;
  }
  const o = namedObject(SITES[site].mapRaw, 'objectives', point);
  return { x: o.x ?? 0, y: o.y ?? 0 };
}

const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

/** True if the player can stand within reachPx of the point with the named door shut. */
function reachableWithin(site: SiteId, closedDoor: string | null, point: string, reachPx: number): boolean {
  const { mapRaw } = SITES[site];
  const map = parseMapData(mapRaw);
  const blockers: Rect[] = [...map.walls];
  if (closedDoor !== null) {
    const d = namedObject(mapRaw, 'doors', closedDoor);
    blockers.push({ x: d.x ?? 0, y: d.y ?? 0, width: d.width ?? 0, height: d.height ?? 0 });
  }
  const cols = Math.ceil(map.widthPx / CELL_PX);
  const rows = Math.ceil(map.heightPx / CELL_PX);
  const centre = (i: number): number => i * CELL_PX + CELL_PX / 2;
  const blocked = (c: number, r: number): boolean =>
    blockers.some((b) => inside(b, centre(c), centre(r)));

  const start = namedObject(mapRaw, 'spawn', 'playerStart');
  const startC = Math.floor((start.x ?? 0) / CELL_PX);
  const startR = Math.floor((start.y ?? 0) / CELL_PX);
  if (blocked(startC, startR)) {
    throw new Error(`${site} player start sits inside a wall`);
  }
  const target = evidencePoint(site, point);

  const seen = new Uint8Array(cols * rows);
  const queue: number[] = [startR * cols + startC];
  seen[queue[0]] = 1;
  while (queue.length > 0) {
    const index = queue.pop() as number;
    const c = index % cols;
    const r = (index - c) / cols;
    if (Math.hypot(centre(c) - target.x, centre(r) - target.y) <= reachPx) {
      // The larger photo radius can extend through a wall, but the lens cannot.
      if (point !== 'workstation' || !segmentBlocked(centre(c), centre(r), target.x, target.y, blockers)) {
        return true;
      }
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const next = nr * cols + nc;
      if (seen[next] || blocked(nc, nr)) continue;
      seen[next] = 1;
      queue.push(next);
    }
  }
  return false;
}

const CASES = [
  { site: 'data-centre', door: 'noc', point: 'console', rangePx: HIJACK.console.interactRangePx, control: 'noc-door' },
  { site: 'data-centre', door: 'noc', point: 'workstation', rangePx: OBJECTIVES.photoRangePx, control: 'noc-door' },
  { site: 'data-centre', door: 'cage', point: 'Rack A', rangePx: OBJECTIVES.scanRangePx, control: 'cage-door' },
  { site: 'data-centre', door: 'cage', point: 'Rack B', rangePx: OBJECTIVES.scanRangePx, control: 'cage-door' },
  { site: 'warehouse', door: 'cage', point: 'Test parcel', rangePx: OBJECTIVES.parcelRangePx, control: 'cage-door' },
  { site: 'warehouse', door: 'office', point: 'workstation', rangePx: OBJECTIVES.photoRangePx, control: 'office-door' },
] as const;

describe('only way in', () => {
  it.each(CASES)('$site: $point cannot be reached without passing the $door door', (c) => {
    expect(reachableWithin(c.site, c.door, c.point, c.rangePx + BODY_MARGIN_PX)).toBe(false);
  });
  it.each(CASES)('$site: $point is reachable once the $door door is open', (c) => {
    expect(reachableWithin(c.site, null, c.point, c.rangePx + BODY_MARGIN_PX)).toBe(true);
  });
});
