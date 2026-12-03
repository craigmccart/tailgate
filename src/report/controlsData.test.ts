import { describe, expect, it } from 'vitest';
import levels from '../../public/data/levels.json';
import buildingCCameras from '../../public/data/building-c/cameras.json';
import buildingCControls from '../../public/data/building-c/controls.json';
import dataCentreCameras from '../../public/data/data-centre/cameras.json';
import dataCentreControls from '../../public/data/data-centre/controls.json';
import warehouseCameras from '../../public/data/warehouse/cameras.json';
import warehouseControls from '../../public/data/warehouse/controls.json';
import buildingCMapRaw from '../../public/maps/building-c.json?raw';
import dataCentreMapRaw from '../../public/maps/data-centre.json?raw';
import warehouseMapRaw from '../../public/maps/warehouse.json?raw';
import { parseControls, validateControls, type CameraCircuits } from './controlsAssessed';

interface RawControls {
  controls: { id: string; name: string; bypassedIf?: string[]; cameras?: string[] }[];
}

const SITES: { id: string; controls: RawControls; cameras: CameraCircuits; mapRaw: string }[] = [
  { id: 'building-c', controls: buildingCControls, cameras: buildingCCameras, mapRaw: buildingCMapRaw },
  { id: 'data-centre', controls: dataCentreControls, cameras: dataCentreCameras, mapRaw: dataCentreMapRaw },
  { id: 'warehouse', controls: warehouseControls, cameras: warehouseCameras, mapRaw: warehouseMapRaw },
];

/** Names of the photo objectives in a map's objectives layer. */
function photoObjectives(mapRaw: string): string[] {
  const map = JSON.parse(mapRaw) as {
    layers: { name: string; objects?: { name?: string; type?: string; class?: string }[] }[];
  };
  const objects = map.layers.find((l) => l.name === 'objectives')?.objects ?? [];
  return objects.filter((o) => (o.type ?? o.class) === 'photo').map((o) => o.name ?? '');
}

const tokens = (raw: RawControls): string[] => raw.controls.flatMap((c) => c.bypassedIf ?? []);

describe('controls schedules', () => {
  it.each(SITES)('$id points levels.json at its controls file', (site) => {
    const level = levels.levels.find((l) => l.id === site.id);
    expect(level?.controls).toBe(`data/${site.id}/controls.json`);
  });

  it.each(SITES)('$id schedule validates against its cameras', (site) => {
    const parsed = parseControls(site.controls);
    expect(validateControls(parsed, site.cameras)).toEqual([]);
    expect(parsed).toHaveLength(site.controls.controls.length);
  });

  it.each(SITES)('$id covers every camera exactly once', (site) => {
    const listed = site.controls.controls.flatMap((c) => c.cameras ?? []);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(site.cameras.cameras.map((c) => c.id).sort());
  });

  it.each(SITES)('$id lists one control per ingress route', (site) => {
    const all = tokens(site.controls);
    for (const token of ['ingress:smokers', 'ingress:reception', 'ingress:shutter']) {
      expect(all.filter((t) => t === token)).toHaveLength(1);
    }
  });

  it.each(SITES)('$id only names photo objectives that exist', (site) => {
    const photos = photoObjectives(site.mapRaw);
    const named = tokens(site.controls)
      .filter((t) => t.startsWith('secondary:'))
      .map((t) => t.slice('secondary:'.length));
    expect(named.length).toBeGreaterThan(0);
    for (const id of named) {
      expect(photos).toContain(id);
    }
  });

  it('warehouse has no console control', () => {
    expect(tokens(warehouseControls)).not.toContain('anyFeedLooped');
  });
});
