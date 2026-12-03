import { describe, expect, it } from 'vitest';
import buildingC from '../../public/maps/building-c.json?raw';
import dataCentre from '../../public/maps/data-centre.json?raw';
import warehouse from '../../public/maps/warehouse.json?raw';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { parseMapData } from './mapData';
import { FLOOR_MATERIAL_KINDS } from '../config/materials';
import { RENDERED_FLOORS, RENDERED_ROUTE_FLOORS } from '../config/renderedWorld';
import { renderedFloorFor, worldTilePosition } from './tiling';

describe('rendered floors', () => {
  it('maps every authored zone explicitly to a rendered floor that exists', () => {
    const floors = new Set(
      (JSON.parse(manifestRaw) as { assets: { kind: string; id: string }[] }).assets
        .filter((a) => a.kind === 'floor')
        .map((a) => a.id),
    );
    for (const raw of [buildingC, dataCentre, warehouse]) {
      for (const zone of parseMapData(raw).zones) {
        expect(RENDERED_FLOORS[zone.name], zone.name).toBeDefined();
        expect(floors.has(renderedFloorFor(zone.name))).toBe(true);
      }
    }
    expect(Object.values(RENDERED_ROUTE_FLOORS).every((id) => floors.has(id))).toBe(true);
  });

  it('gives car parks tarmac and data halls and server rooms raised floor', () => {
    expect(renderedFloorFor('carPark')).toBe('floor_tarmac');
    for (const z of ['serverRoom', 'hallA', 'hallB', 'cage', 'whCage']) expect(renderedFloorFor(z)).toBe('floor_raised');
    expect(renderedFloorFor('noSuchZone')).toBe('floor_tile');
  });

  it('leaves the gameplay floor kinds alone', () => {
    expect(FLOOR_MATERIAL_KINDS).toEqual(['carpet', 'hardTile', 'concrete', 'raisedFloor']);
  });

  it('anchors tiling to world space', () => {
    expect(worldTilePosition(100, 50, 1 / 3, 192, 192)).toEqual({ x: 108, y: 150 });
    expect(worldTilePosition(-10, 0, 1 / 3, 192, 192).x).toBeCloseTo(162);
  });

  it('lines up two neighbouring zones at their shared edge', () => {
    const s = 1 / 3;
    const f = 288;
    const left = worldTilePosition(64, 0, s, f, f).x;
    const right = worldTilePosition(64 + 320, 0, s, f, f).x;
    expect((left + 320 / s) % f).toBeCloseTo(right);
  });
});
