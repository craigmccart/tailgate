import { describe, expect, it } from 'vitest';
import buildingC from '../../public/maps/building-c.json?raw';
import dataCentre from '../../public/maps/data-centre.json?raw';
import warehouse from '../../public/maps/warehouse.json?raw';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { RENDERED_WALLS } from '../config/renderedWorld';
import type { Rect } from '../systems/occlusion';
import { parseMapData } from './mapData';
import { gameSizeOf, parseRenderedManifest, renderedPropFor } from './renderedAssets';
import {
  isExteriorWall,
  readWallMaterial,
  wallFaceRects,
  wallSideSegments,
  wallTopMaterial,
  widestUncoveredGapPx,
} from './wallFaces';

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));

const MAPS = [['building-c', buildingC], ['warehouse', warehouse], ['data-centre', dataCentre]] as const;
const NONE_WALLS: Record<string, [number, number][]> = {
  'building-c': [[180, 1360]],
  warehouse: [[700, 560], [1400, 560], [400, 760], [1100, 760], [1800, 760]],
  'data-centre': [[260, 340], [1300, 340], [260, 470], [1300, 470], [260, 600], [1300, 600]],
};
const GLASS_WALLS: Record<string, [number, number][]> = {
  'building-c': [[760, 904], [1280, 904]],
  warehouse: [[1876, 240], [1876, 504], [1900, 676]],
  'data-centre': [],
};
const ctxFor = (raw: string, levelId: string, glassUsable = false) => {
  const d = parseMapData(raw);
  return { levelId, zones: d.zones, mapWidthPx: d.widthPx, mapHeightPx: d.heightPx, glassUsable };
};
const wallAt = (raw: string, x: number, y: number) => parseMapData(raw).walls.find((w) => w.x === x && w.y === y)!;

interface TiledPoint {
  name?: string;
  x?: number;
  y?: number;
  rotation?: number;
}

/**
 * Every props-layer object that has a rendered prop, as its game-size rectangle
 * centred on the point, with width and height swapped at a quarter turn.
 */
const footprints = (raw: string): Rect[] => {
  const layer = (JSON.parse(raw) as { layers: { name: string; objects?: TiledPoint[] }[] }).layers.find(
    (l) => l.name === 'props',
  );
  const rects: Rect[] = [];
  for (const o of layer?.objects ?? []) {
    const asset = renderedPropFor(manifest, o.name ?? '');
    if (!asset) continue;
    const size = gameSizeOf(asset, manifest);
    const turn = (((o.rotation ?? 0) % 360) + 360) % 360;
    const swap = turn === 90 || turn === 270;
    const width = swap ? size.height : size.width;
    const height = swap ? size.width : size.height;
    rects.push({ x: (o.x ?? 0) - width / 2, y: (o.y ?? 0) - height / 2, width, height });
  }
  return rects;
};

describe('wall faces', () => {
  it('keeps both faces inside the collision rectangle', () => {
    expect(wallFaceRects({ x: 0, y: 0, width: 100, height: 24 }, 11, 0.5)).toEqual({
      top: { x: 0, y: 0, width: 100, height: 13 }, side: { x: 0, y: 13, width: 100, height: 11 } });
    expect(wallFaceRects({ x: 0, y: 0, width: 100, height: 20 }, 11, 0.5).side.height).toBe(10);
    expect(wallFaceRects({ x: 5, y: 0, width: 24, height: 300 }, 11, 0.5).side).toEqual({ x: 5, y: 289, width: 24, height: 11 });
  });
  it('reads the material property and ignores anything else', () => {
    expect(readWallMaterial('none')).toBe('none');
    expect(readWallMaterial('glass_partition')).toBe('glass_partition');
    expect(readWallMaterial('brick')).toBeUndefined();
    expect(readWallMaterial(3)).toBeUndefined();
  });
  it('uses warehouse block on exterior walls, including above the zoned area', () => {
    const ctx = ctxFor(buildingC, 'building-c');
    const extTop = wallAt(buildingC, 64, 352);
    expect(isExteriorWall(extTop, ctx)).toBe(true);
    expect(wallTopMaterial(extTop, ctx)).toBe('warehouse_block');
    expect(wallSideSegments(extTop, ctx).every((s) => s.material === 'warehouse_block')).toBe(true);
  });
  it('does not treat an unzoned gap inside the building as exterior', () => {
    expect(isExteriorWall(wallAt(buildingC, 296, 496), ctxFor(buildingC, 'building-c'))).toBe(false);
  });
  it('falls back from glass until the render is frosted and opaque', () => {
    const wall = { x: 0, y: 100, width: 64, height: 24, material: 'glass_partition' as const };
    const ctx = { levelId: 'building-c', zones: [], mapWidthPx: 2400, mapHeightPx: 1600, glassUsable: false };
    expect(wallTopMaterial(wall, ctx)).toBe('office_plaster');
    expect(wallTopMaterial(wall, { ...ctx, glassUsable: true })).toBe('glass_partition');
  });
  it('gives a none wall no top and no side', () => {
    const wall = { x: 0, y: 100, width: 64, height: 24, material: 'none' as const };
    const ctx = { levelId: 'warehouse', zones: [], mapWidthPx: 2400, mapHeightPx: 1600, glassUsable: true };
    expect(wallTopMaterial(wall, ctx)).toBeNull();
    expect(wallSideSegments(wall, ctx)).toEqual([]);
  });
  it('splits a long wall by the zone to its south', () => {
    // The corridor to the north keeps the wall inside the zoned area, so it is
    // not exterior and the zones to its south pick the side material.
    const zones = [
      { name: 'corridor', x: 0, y: 0, width: 320, height: 100, restricted: false, exterior: false },
      { name: 'office', x: 0, y: 124, width: 160, height: 100, restricted: false, exterior: false },
      { name: 'serverRoom', x: 160, y: 124, width: 160, height: 100, restricted: false, exterior: false },
    ];
    const segs = wallSideSegments({ x: 0, y: 100, width: 320, height: 24 },
      { levelId: 'building-c', zones, mapWidthPx: 2400, mapHeightPx: 1600, glassUsable: false });
    expect(segs.map((s) => s.material)).toEqual(['office_plaster', 'data_hall_panel']);
    expect(segs.reduce((n, s) => n + s.width, 0)).toBe(320);
  });
  it('measures the widest uncovered stretch of a wall', () => {
    const wall = { x: 0, y: 0, width: 100, height: 20 };
    expect(widestUncoveredGapPx(wall, [{ x: 4, y: -8, width: 40, height: 36 }, { x: 52, y: -8, width: 40, height: 36 }])).toBe(8);
    expect(widestUncoveredGapPx(wall, [])).toBe(100);
  });
  it.each(MAPS)('%s: exactly the listed walls are none', (site, raw) => {
    const none = parseMapData(raw).walls.filter((w) => w.material === 'none').map((w) => [w.x, w.y]);
    expect(none).toEqual(NONE_WALLS[site]);
  });
  it.each(MAPS)('%s: exactly the listed walls are glass partitions', (site, raw) => {
    const glass = parseMapData(raw).walls.filter((w) => w.material === 'glass_partition').map((w) => [w.x, w.y]);
    expect(glass).toEqual(GLASS_WALLS[site]);
  });
  it.each(MAPS)('%s: the props on every none wall cover it with no gap wider than noneMaxGapPx', (site, raw) => {
    for (const [x, y] of NONE_WALLS[site]) {
      expect(widestUncoveredGapPx(wallAt(raw, x, y), footprints(raw)), `${site} ${x},${y}`).toBeLessThanOrEqual(RENDERED_WALLS.noneMaxGapPx);
    }
  });
  it.each(MAPS)('%s: no wall is dropped or moved by the material property', (_n, raw) => {
    const layer = JSON.parse(raw).layers.find((l: { name: string }) => l.name === 'walls').objects;
    expect(parseMapData(raw).walls.map(({ x, y, width, height }) => ({ x, y, width, height })))
      .toEqual(layer.map((o: { x: number; y: number; width: number; height: number }) => ({ x: o.x, y: o.y, width: o.width, height: o.height })));
  });
});
