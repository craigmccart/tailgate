import { describe, expect, it } from 'vitest';
import registry from '../../public/data/levels.json';
import dc from '../../public/maps/data-centre.json';
import warehouse from '../../public/maps/warehouse.json';
import { generateReport } from '../report/generateReport';
import { getMission, recordAction, resetMission } from '../state/mission';
import { getRunStats } from '../state/runStats';
import { actionFor, availableActions, inReach, missionGoals } from './missionGoals';
import { objectiveBearing } from './survey';

function objectives(map: typeof dc | typeof warehouse) {
  return map.layers.find(layer => layer.name === 'objectives')!.objects
    .map(({ name, type, x, y }) => ({ id: name, kind: type, x, y }));
}

const initial = { planted: false, photographed: [] };
const racks = objectives(dc);
const parcels = objectives(warehouse);
const scans = availableActions(racks, initial);

describe('site actions', () => {
  it('marks a scan at both ends of both actual customer rows', () => {
    expect(scans.map(p => p.id)).toEqual(['Rack A', 'Rack B']);
    for (const point of scans) {
      const row = dc.layers.find(l => l.name === 'props')!.objects
        .filter(o => o.name === 'prop_server' && o.x > 2124 && o.y === point.y);
      expect(row).toHaveLength(5);
      for (const server of row) {
        for (const offset of [-55, 55]) expect(inReach({ x: server.x, y: server.y + offset }, point)).toBe(true);
      }
      expect(actionFor(point).ms).toBe(1500);
    }
  });

  it.each(scans)('accepts $id first and guides the player to the remaining row', first => {
    const state = { ...initial, completedActions: [first.id] };
    expect(missionGoals(racks, 0, state, first)).toMatchObject({
      ready: false, target: scans.find(p => p.id !== first.id),
    });
    expect(availableActions(racks, { ...state, completedActions: scans.map(p => p.id) })).toEqual([]);
  });

  it('keeps SW visible in reach and on the way back to the car park', () => {
    const player = { x: 2298, y: 503 };
    expect(objectiveBearing(player, scans[1], [])).toBe('IN REACH   SOUTH-WEST (SW)');
    const spawn = dc.layers.find(l => l.name === 'spawn')!.objects[0];
    expect(objectiveBearing(player, spawn, [])).toBe('HEAD SOUTH-WEST (SW)');
  });

  it('requires collection before dispatch and clears progress on a fresh run', () => {
    resetMission('warehouse');
    const [pickup] = availableActions(parcels, getMission());
    expect(pickup.kind).toBe('collect');
    const bay = parcels.find(p => p.kind === 'deliver')!;
    expect(missionGoals(parcels, 0, getMission(), bay).target).toEqual(pickup);
    recordAction(pickup.id);
    recordAction(pickup.id);
    expect(getMission().completedActions).toEqual([pickup.id]);
    expect(availableActions(parcels, getMission())).toEqual([bay]);
    expect(missionGoals(parcels, 0, getMission(), bay).ready).toBe(false);
    resetMission();
    expect(availableActions(parcels, getMission())).toEqual([pickup]);
  });

  it('uses the right weather, kit and report finding for each site', () => {
    expect(registry.levels.map(l => l.weather)).toEqual(['rain', 'clear', 'snow']);
    for (const level of registry.levels.slice(1)) {
      const report = generateReport(getRunStats(), { ...initial, planted: true }, level);
      expect(level.kit).not.toMatch(/probe/i);
      expect(report.findings[0].text).toContain(level.id === 'data-centre' ? 'rack tags' : 'test parcel');
    }
  });
});
