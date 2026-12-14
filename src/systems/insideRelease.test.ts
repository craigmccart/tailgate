import { expect, it } from 'vitest';
import levels from '../../public/data/levels.json';
import office from '../../public/maps/building-c.json';
import warehouse from '../../public/maps/warehouse.json';
import map from '../../public/maps/data-centre.json';
import { InsideRelease } from './insideRelease';
import { inReach } from './missionGoals';

const sites = [
  { id: 'building-c', map: office }, { id: 'data-centre', map }, { id: 'warehouse', map: warehouse },
];
const panel = levels.levels.find(l => l.id === 'data-centre')!.exitReleases.find(p => p.door === 'cage')!;
const object = (layer: string, name: string) =>
  map.layers.find(l => l.name === layer)!.objects.find(o => o.name === name)!;
const door = object('doors', panel.door);
const room = object('zones', panel.zone);
const atGate = { x: door.x + door.width + 35, y: door.y + door.height / 2 };
const threshold = { x: door.x + door.width / 2, y: atGate.y };
const outside = { x: door.x - 10, y: atGate.y };

it.each(sites)('$id has exactly one inside button per badge door and none on timed doors', site => {
  const switches = levels.levels.find(l => l.id === site.id)!.exitReleases;
  const doors = site.map.layers.find(l => l.name === 'doors')!.objects.filter(o => o.type === 'badge');
  const zones = site.map.layers.find(l => l.name === 'zones')!.objects;
  expect(switches.map(p => p.door).sort()).toEqual(doors.map(d => d.name).sort());
  for (const gate of doors) {
    const button = switches.find(p => p.door === gate.name)!;
    const zone = zones.find(z => z.name === button.zone)!;
    const release = new InsideRelease(button, zone, gate);
    const vertical = gate.height > gate.width;
    const left = button.x < gate.x;
    const inner = {
      x: vertical ? (left ? gate.x - 22 : gate.x + gate.width + 22) : gate.x + gate.width / 2,
      y: vertical ? gate.y + gate.height / 2 : gate.y - 22,
    };
    const outer = { x: 2 * gate.x + gate.width - inner.x, y: 2 * gate.y + gate.height - inner.y };
    const needsScans = site.id === 'data-centre' && gate.name === 'cage';
    release.update(0, inner, false, true);
    expect(release.open, gate.name).toBe(!needsScans);
    release.update(10, inner, true, true);
    expect(release.open, gate.name).toBe(true);
    release.update(20, outer, true, true);
    expect(release.open, gate.name).toBe(false);
    expect(release.prompt).toBeNull();
  }
});

it('requires both scans and a new press in the hosting cage', () => {
  expect(door.type).toBe('badge');
  const release = new InsideRelease(panel, room, door);
  release.update(10, atGate, false, true);
  expect(release.prompt).toBeNull();
  expect(release.open).toBe(false);
  release.update(20, atGate, true, false);
  expect(release.prompt).toContain('PRESS A OR E');
  expect(release.open).toBe(false);
  expect(inReach(atGate, panel)).toBe(true);
  release.update(30, atGate, true, true);
  expect(release.open).toBe(true);
});

it('cannot be reached through the door, from the threshold or from a rack', () => {
  const release = new InsideRelease(panel, room, door);
  expect(inReach(outside, panel)).toBe(true); // Distance alone would allow a press.
  for (const position of [outside, threshold, object('objectives', 'Rack A'), object('objectives', 'Rack B')]) {
    release.update(10, position, true, true);
    expect(release.open).toBe(false);
    expect(release.prompt).toBeNull();
  }
});

it('times out, can be retried and relatches as soon as the player exits', () => {
  const release = new InsideRelease(panel, room, door);
  release.update(0, atGate, true, true);
  release.update(panel.openMs - 1, atGate, true, false);
  expect(release.open).toBe(true);
  release.update(panel.openMs, atGate, true, false);
  expect(release.open).toBe(false);
  release.update(panel.openMs + 1, atGate, true, true);
  expect(release.open).toBe(true);
  release.update(panel.openMs + 2, outside, true, true);
  expect(release.open).toBe(false);
});

it('never closes on a slow crossing or grants a return trip', () => {
  const release = new InsideRelease(panel, room, door);
  release.update(0, atGate, true, true);
  release.update(panel.openMs + 500, threshold, true, false);
  expect(release.open).toBe(true);
  release.update(panel.openMs + 900, { ...outside, x: door.x - 2 }, true, false);
  expect(release.open).toBe(true);
  release.update(panel.openMs + 1000, outside, true, false);
  expect(release.open).toBe(false);
  release.update(panel.openMs + 1001, outside, true, true);
  expect(release.open).toBe(false);
});
