import levels from '../../public/data/levels.json';
import { furnitureBounds } from './footprints';
import { readDecorationLayer } from './mapPresentation';
import { rectContains, segmentBlocked } from '../systems/occlusion';
import { OBJECTIVES } from '../config/objectives';
import { describe, expect, it } from 'vitest';
import buildingC from '../../public/maps/building-c.json?raw';
import dataCentre from '../../public/maps/data-centre.json?raw';
import warehouse from '../../public/maps/warehouse.json?raw';
import buildingCGuards from '../../public/data/building-c/guards.json?raw';
import dataCentreGuards from '../../public/data/data-centre/guards.json?raw';
import warehouseGuards from '../../public/data/warehouse/guards.json?raw';
import buildingCStaff from '../../public/data/building-c/staff.json?raw';
import dataCentreStaff from '../../public/data/data-centre/staff.json?raw';
import warehouseStaff from '../../public/data/warehouse/staff.json?raw';
import buildingCCameras from '../../public/data/building-c/cameras.json?raw';
import dataCentreCameras from '../../public/data/data-centre/cameras.json?raw';
import warehouseCameras from '../../public/data/warehouse/cameras.json?raw';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import phase23 from './phase23Dressing.json';
import { NavGrid, type NavPoint } from '../systems/NavGrid';
import type { Rect } from '../systems/occlusion';
import { parseMapData } from './mapData';
import { readMarkingLayer, type Marking, type TiledMarkingObject } from './markings';
import { gameSizeOf, parseRenderedManifest, renderedPropFor } from './renderedAssets';
import { overlapShare, pointSegmentDistance, rectContainsPoint, rectsOverlap } from './dressingSafety';
import { wallSideSegments, wallTopMaterial } from './wallFaces';

/**
 * Phase 24 dressing safety (P24-11, P24-17, G1, G2). The dressing is
 * presentation only, so these tests stand guard over what it may not do:
 * change a Phase 23 object, sit on a door, objective, spawn, breaker or
 * console, put a raised prop on a patrol or staff route, park a vehicle on
 * open ground, or use a name the site does not load. Tasks 13 and 14 append
 * their site to DRESSED_SITES.
 */

type SiteId = 'building-c' | 'data-centre' | 'warehouse';

interface PhaseObject {
  id: number;
  name: string;
  x: number;
  y: number;
  rotation: number;
  properties?: unknown[];
}

interface TiledObject {
  id?: number;
  name?: string;
  type?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  properties?: { name: string; value: unknown }[];
}

interface TiledMap {
  width: number;
  height: number;
  tilewidth: number;
  tileheight: number;
  layers: { name: string; objects?: TiledObject[] }[];
}

interface Route {
  route: NavPoint[];
  cautiousExtra?: NavPoint[];
}

const SITES: Record<SiteId, { map: string; guards: string; staff: string; cameras: string }> = {
  'building-c': { map: buildingC, guards: buildingCGuards, staff: buildingCStaff, cameras: buildingCCameras },
  'data-centre': { map: dataCentre, guards: dataCentreGuards, staff: dataCentreStaff, cameras: dataCentreCameras },
  warehouse: { map: warehouse, guards: warehouseGuards, staff: warehouseStaff, cameras: warehouseCameras },
};
const SITES_ALL: SiteId[] = ['building-c', 'data-centre', 'warehouse'];
const DRESSED_SITES: SiteId[] = ['building-c', 'warehouse', 'data-centre'];

/** The only names a site's new dressing may use: in the manifest with that site in `sites`. */
const ALLOWED: Partial<Record<SiteId, readonly string[]>> = {
  'building-c': [
    'env_van', 'env_sofa', 'env_plant', 'env_plant_small', 'env_desk_lamp', 'prop_shelf_office', 'env_fridge',
    'env_coffee_machine', 'env_table_round', 'env_plant_machine', 'env_dock_leveller', 'prop_crate_long', 'env_box',
    'env_monitor', 'env_keyboard', 'env_chair', 'env_coat_rack',
  ],
  warehouse: [
    'env_cone_road', 'env_conveyor', 'prop_crate_small', 'prop_crate_long', 'env_monitor', 'env_chair', 'env_plant',
    'prop_shelf_office', 'env_table_round', 'env_vending', 'env_coat_rack', 'env_chair_plain', 'env_dock_leveller',
  ],
  'data-centre': [
    'env_plant_machine', 'env_warning_sign', 'env_monitor', 'env_chair', 'env_sofa', 'env_plant', 'env_dock_leveller',
    'prop_crate_small', 'env_box',
  ],
};
/** Floor plates: these go in the decals layer, everything else in props. */
const DECAL_NAMES = ['env_dock_leveller'];
const VEHICLE = /^(env_van|env_van_delivery|env_car_.*|env_container|env_tank|env_skip|env_dumpster)$/;

/** Clearances in world px. */
const POINT_CLEARANCE_PX = 32;
const MARKING_GROW_PX = 16;
const ROUTE_CLEARANCE_PX = 24;
const VEHICLE_ON_WALL_SHARE = 0.8;

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const fixture = phase23 as Record<SiteId, { props: PhaseObject[]; decals: PhaseObject[] }>;

const mapOf = (site: SiteId): TiledMap => JSON.parse(SITES[site].map) as TiledMap;
const layerObjects = (site: SiteId, name: string): TiledObject[] =>
  mapOf(site).layers.find((l) => l.name === name)?.objects ?? [];

function newObjects(site: SiteId, layer: 'props' | 'decals'): TiledObject[] {
  const known = new Set(fixture[site][layer].map((o) => o.id));
  return layerObjects(site, layer).filter((o) => !known.has(o.id ?? -1));
}

function markingsOf(site: SiteId, warn: (m: string) => void = () => {}): Marking[] {
  const layer = mapOf(site).layers.find((l) => l.name === 'markings') as { objects: TiledMarkingObject[] } | undefined;
  return readMarkingLayer(layer, warn);
}

/** Objective points, the spawn, the breaker and the console. */
function keyPoints(site: SiteId): NavPoint[] {
  const cams = JSON.parse(SITES[site].cameras) as { breaker?: NavPoint; console?: NavPoint };
  const points = [...layerObjects(site, 'objectives'), ...layerObjects(site, 'spawn')].map((o) => ({ x: o.x ?? 0, y: o.y ?? 0 }));
  if (cams.breaker) points.push({ x: cams.breaker.x, y: cams.breaker.y });
  if (cams.console) points.push({ x: cams.console.x, y: cams.console.y });
  return points;
}

/** Each leg of a closed loop, including the one from the last node home. */
const legs = (route: readonly NavPoint[]): [NavPoint, NavPoint][] => route.map((n, i) => [n, route[(i + 1) % route.length]]);

/** Every straight segment a guard or staff member walks on this site. */
function routeSegments(site: SiteId): [NavPoint, NavPoint][] {
  const map = mapOf(site);
  const data = parseMapData(SITES[site].map);
  const grid = new NavGrid(map.width * map.tilewidth, map.height * map.tileheight, data.walls);
  const segments: [NavPoint, NavPoint][] = [];
  const { guards } = JSON.parse(SITES[site].guards) as { guards: Route[] };
  for (const guard of guards) {
    for (const round of [guard.route, [...guard.route, ...(guard.cautiousExtra ?? [])]]) {
      for (const [from, to] of legs(round)) {
        const path = grid.findPath(from.x, from.y, to.x, to.y, []);
        expect(path, `${site} path ${from.x},${from.y} -> ${to.x},${to.y}`).not.toBeNull();
        const line = [from, ...(path ?? [])];
        for (let i = 0; i + 1 < line.length; i++) segments.push([line[i], line[i + 1]]);
      }
    }
  }
  const { staff } = JSON.parse(SITES[site].staff) as { staff: Route[] };
  for (const member of staff) segments.push(...legs(member.route));
  return segments;
}

/** The zone a point belongs to: the smallest zone that contains it. */
function zoneOf(site: SiteId, x: number, y: number): string | undefined {
  const zones = parseMapData(SITES[site].map).zones.filter((z) => rectContainsPoint(z, x, y));
  zones.sort((a, b) => a.width * a.height - b.width * b.height);
  return zones[0]?.name;
}

const ctxFor = (raw: string, levelId: string) => {
  const d = parseMapData(raw);
  return { levelId, zones: d.zones, mapWidthPx: d.widthPx, mapHeightPx: d.heightPx, glassUsable: false };
};

describe('dressing safety helpers', () => {
  it('measures a point to a segment, past an end to the end point', () => {
    expect(pointSegmentDistance(0, 5, -10, 0, 10, 0)).toBe(5);
    expect(pointSegmentDistance(13, 4, -10, 0, 10, 0)).toBe(5);
    expect(pointSegmentDistance(-13, -4, -10, 0, 10, 0)).toBe(5);
    expect(pointSegmentDistance(3, 4, 0, 0, 0, 0)).toBe(5);
  });
  it('tests a point in a rectangle, optionally grown', () => {
    const r = { x: 0, y: 0, width: 10, height: 10 };
    expect(rectContainsPoint(r, 5, 5)).toBe(true);
    expect(rectContainsPoint(r, 12, 5)).toBe(false);
    expect(rectContainsPoint(r, 12, 5, 2)).toBe(true);
  });
  it('treats touching rectangles as not overlapping', () => {
    expect(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 })).toBe(true);
    expect(rectsOverlap({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 0, width: 10, height: 10 })).toBe(false);
  });
  it('measures the share of a rectangle inside a set of rectangles', () => {
    const a = { x: 0, y: 0, width: 20, height: 10 };
    expect(overlapShare(a, [{ x: 10, y: -5, width: 50, height: 50 }])).toBe(0.5);
    expect(overlapShare(a, [])).toBe(0);
    expect(overlapShare(a, [{ x: -5, y: -5, width: 50, height: 50 }])).toBe(1);
  });
});

describe('Phase 24 dressing', () => {
  it.each(SITES_ALL)('%s: every Phase 23 prop and decal is still there, unchanged', (site) => {
    for (const layer of ['props', 'decals'] as const) {
      const objects = layerObjects(site, layer);
      for (const before of fixture[site][layer]) {
        const now = objects.find((o) => o.id === before.id);
        expect(now, `${site} ${layer} id ${before.id}`).toBeDefined();
        expect({ name: now?.name, x: now?.x, y: now?.y, rotation: now?.rotation ?? 0, properties: now?.properties })
          .toEqual({ name: before.name, x: before.x, y: before.y, rotation: before.rotation, properties: before.properties });
      }
    }
  });

  it.each(DRESSED_SITES)('%s: every zone gets at least two Phase 24 details', (site) => {
    const counts = new Map<string, number>(parseMapData(SITES[site].map).zones.map((z) => [z.name, 0]));
    const centres: NavPoint[] = [
      ...markingsOf(site).map((m) => ({ x: m.x + m.width / 2, y: m.y + m.height / 2 })),
      ...[...newObjects(site, 'props'), ...newObjects(site, 'decals')].map((o) => ({ x: o.x ?? 0, y: o.y ?? 0 })),
    ];
    for (const c of centres) {
      const zone = zoneOf(site, c.x, c.y);
      if (zone) counts.set(zone, (counts.get(zone) ?? 0) + 1);
    }
    for (const [zone, count] of counts) expect(count, `${site} ${zone}`).toBeGreaterThanOrEqual(2);
  });

  it.each(DRESSED_SITES)('%s: nothing sits on a door, objective, spawn, breaker or console', (site) => {
    const doors = parseMapData(SITES[site].map).doors;
    const points = keyPoints(site);
    for (const m of markingsOf(site)) {
      const where = `${site} ${m.kind} at ${m.x},${m.y}`;
      for (const door of doors) expect(rectsOverlap(m, door), `${where} on a door`).toBe(false);
      for (const p of points) expect(rectContainsPoint(m, p.x, p.y, MARKING_GROW_PX), `${where} on ${p.x},${p.y}`).toBe(false);
    }
    for (const o of [...newObjects(site, 'props'), ...newObjects(site, 'decals')]) {
      const x = o.x ?? 0;
      const y = o.y ?? 0;
      const where = `${site} ${o.name} at ${x},${y}`;
      for (const door of doors) expect(rectContainsPoint(door, x, y), `${where} in a doorway`).toBe(false);
      for (const p of points) expect(Math.hypot(x - p.x, y - p.y), `${where} near ${p.x},${p.y}`).toBeGreaterThanOrEqual(POINT_CLEARANCE_PX);
    }
  });

  it.each(DRESSED_SITES)('%s: raised props stay off patrol and staff routes', (site) => {
    const segments = routeSegments(site);
    const tooClose: string[] = [];
    for (const o of newObjects(site, 'props')) {
      const x = o.x ?? 0;
      const y = o.y ?? 0;
      for (const [a, b] of segments) {
        const d = pointSegmentDistance(x, y, a.x, a.y, b.x, b.y);
        if (d < ROUTE_CLEARANCE_PX) tooClose.push(`${o.name} at ${x},${y} is ${d.toFixed(1)} px from ${a.x},${a.y} -> ${b.x},${b.y}`);
      }
    }
    expect(tooClose, site).toEqual([]);
  });

  it.each(DRESSED_SITES)('%s: vehicles stand only on vehicle walls', (site) => {
    const noneWalls: Rect[] = parseMapData(SITES[site].map).walls.filter((w) => w.material === 'none');
    for (const o of [...layerObjects(site, 'props'), ...layerObjects(site, 'decals')]) {
      if (!VEHICLE.test(o.name ?? '')) continue;
      const asset = renderedPropFor(manifest, o.name ?? '');
      expect(asset, `${site} ${o.name} has a rendered prop`).toBeDefined();
      if (!asset) continue;
      const size = gameSizeOf(asset, manifest);
      const turn = (((o.rotation ?? 0) % 360) + 360) % 360;
      const swap = turn === 90 || turn === 270;
      const width = swap ? size.height : size.width;
      const height = swap ? size.width : size.height;
      const footprint = { x: (o.x ?? 0) - width / 2, y: (o.y ?? 0) - height / 2, width, height };
      expect(overlapShare(footprint, noneWalls), `${site} ${o.name} at ${o.x},${o.y}`).toBeGreaterThanOrEqual(VEHICLE_ON_WALL_SHARE);
    }
  });

  it.each(DRESSED_SITES)('%s: only allowed names are used and markings parse cleanly', (site) => {
    const allowed = ALLOWED[site] ?? [];
    for (const o of newObjects(site, 'props')) {
      expect(allowed, `${site} prop ${o.name}`).toContain(o.name);
      expect(DECAL_NAMES, `${site} prop ${o.name} belongs in decals`).not.toContain(o.name);
    }
    for (const o of newObjects(site, 'decals')) {
      expect(allowed, `${site} decal ${o.name}`).toContain(o.name);
      expect(DECAL_NAMES, `${site} decal ${o.name} belongs in props`).toContain(o.name);
    }
    for (const o of [...newObjects(site, 'props'), ...newObjects(site, 'decals')]) {
      const names = o.properties?.map((p) => p.name) ?? [];
      expect(names, `${site} ${o.name} carries no scale`).not.toContain('scale');
    }
    const warnings: string[] = [];
    const markings = markingsOf(site, (m) => warnings.push(m));
    expect(markings.length).toBeGreaterThan(0);
    expect(warnings).toEqual([]);
  });

  it('parks the solid Building C van inside visitor bay V-01 without drawing a wall over it', () => {
    const bank = markingsOf('building-c').find(m => m.kind === 'parking_bay' && m.text === 'VISITOR')!;
    const sprite = layerObjects('building-c', 'props').find(p => p.name === 'env_van')!;
    const van = parseMapData(buildingC).walls.find(w =>
      w.x + w.width / 2 === sprite.x && w.y + w.height / 2 === sprite.y)!;
    expect(sprite.rotation).toBe(0);
    expect(overlapShare(van, [{ ...bank, width: bank.width / bank.bays! }])).toBe(1);
    const spawn = layerObjects('building-c', 'spawn').find(p => p.name === 'playerStart')!;
    expect(spawn.x).toBeLessThan(van.x - 16);
    expect(Math.hypot(spawn.x! - van.x, spawn.y! - sprite.y!)).toBeLessThan(OBJECTIVES.exfilRangePx);
    expect(van.material).toBe('none');
    expect(wallTopMaterial(van, ctxFor(buildingC, 'building-c'))).toBeNull();
    expect(wallSideSegments(van, ctxFor(buildingC, 'building-c'))).toEqual([]);
  });
});

describe('Playable furniture and checkpoints', () => {
  it.each(SITES_ALL)('%s: staff can walk their shifts and guards start clear', site => {
    const props = readDecorationLayer({ objects: layerObjects(site, 'props') });
    const desk = JSON.parse(SITES[site].cameras).console;
    const bounds = furnitureBounds(props, desk);
    const padded = bounds.map(b => ({
      x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16,
    }));
    const staff = JSON.parse(SITES[site].staff).staff as Route[];
    const guards = JSON.parse(SITES[site].guards).guards as Route[];
    for (const member of [...guards, ...staff]) {
      const { x, y } = member.route[0];
      expect.soft(padded.find(b => rectContains(b, x, y)), `spawn ${x},${y}`).toBeUndefined();
    }
    for (const member of staff) {
      for (const [a, b] of legs(member.route)) {
        const blocked = padded.find(r => rectContains(r, a.x, a.y) ||
          segmentBlocked(a.x, a.y, b.x, b.y, [r]));
        expect.soft(blocked, `staff ${a.x},${a.y} to ${b.x},${b.y}`).toBeUndefined();
      }
    }
  });

  it.each(SITES_ALL)('%s: every entrance can reach every interaction when doors open', site => {
    const data = parseMapData(SITES[site].map);
    const props = readDecorationLayer({ objects: layerObjects(site, 'props') });
    const furniture = furnitureBounds(props, JSON.parse(SITES[site].cameras).console);
    const grid = new NavGrid(data.widthPx, data.heightPx, [...data.walls, ...furniture]);
    const staff = JSON.parse(SITES[site].staff).staff as Route[];
    const guards = JSON.parse(SITES[site].guards).guards as Route[];
    const level = levels.levels.find(l => l.id === site)!;
    for (const { x, y } of Object.values(level.restartPoints)) {
      for (const person of [...staff, ...guards]) {
        expect(Math.hypot(x - person.route[0].x, y - person.route[0].y)).toBeGreaterThan(90);
      }
      grid.setDynamicBlockers(data.doors);
      expect(grid.isBlockedAt(x, y)).toBe(false);
      grid.setDynamicBlockers([]);
      for (const target of keyPoints(site)) {
        // The console monitor and some evidence sit on a solid desk.
        const approaches = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({
          x: target.x + 36 * Math.cos(i * Math.PI / 4),
          y: target.y + 36 * Math.sin(i * Math.PI / 4),
        }));
        const reachable = approaches.some(p => {
          if (grid.isBlockedAt(p.x, p.y)) return false;
          const path = grid.findPath(x, y, p.x, p.y);
          const last = path?.[path.length - 1];
          return last && Math.hypot(last.x - target.x, last.y - target.y) < OBJECTIVES.interactRangePx;
        });
        expect(reachable, JSON.stringify(target)).toBe(true);
      }
    }
  });
});
