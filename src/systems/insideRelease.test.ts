import { expect, it } from 'vitest';
import levels from '../../public/data/levels.json';
import map from '../../public/maps/data-centre.json';
import { InsideRelease } from './insideRelease';
import { inReach } from './missionGoals';

const switches = levels.levels.filter(level => level.exitRelease);
const panel = switches[0].exitRelease!;
const object = (layer: string, name: string) =>
  map.layers.find(l => l.name === layer)!.objects.find(o => o.name === name)!;
const door = object('doors', panel.door);
const room = object('zones', panel.zone);
const atGate = { x: door.x + door.width + 35, y: door.y + door.height / 2 };
const threshold = { x: door.x + door.width / 2, y: atGate.y };
const outside = { x: door.x - 10, y: atGate.y };

it('only equips the data centre cage and requires completion and a new press', () => {
  expect(switches.map(level => level.id)).toEqual(['data-centre']);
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
