import { describe, expect, it } from 'vitest';
import building from '../../public/maps/building-c.json?raw';
import centre from '../../public/maps/data-centre.json?raw';
import warehouse from '../../public/maps/warehouse.json?raw';
import { parseMapData } from '../world/mapData';
import type { DoorKind } from '../world/BuildingMap';
import { DOORS } from '../config/doors';
import { guardCrossing, returnToSite } from './guardReturn';
import { holdForCrossing } from './doorMotion';
import { nextOpeningMs, openTimeLeft } from './shift';
import { NavGrid } from './NavGrid';

describe.each([['Building C', building], ['Data centre', centre], ['Warehouse', warehouse]])(
  '%s guard returns', (_, raw) => {
    const map = parseMapData(raw);
    const objects = JSON.parse(raw).layers.find((l: { name: string }) => l.name === 'doors').objects;
    const gates = map.doors.map((rect, i) => ({
      rect: { ...rect, id: objects[i].name as string, kind: objects[i].type as DoorKind },
      isOpen: false,
    }));
    const shutter = gates.find(g => g.rect.kind === 'shutter')!.rect;

    it.each(['smokers', 'reception', 'shutter'])('waits for %s even when distant gates open', id => {
      const gate = gates.find(g => g.rect.id === id)!;
      const r = gate.rect;
      const x = r.x + r.width / 2;
      const waiting = { x, y: r.y + r.height + DOORS.returnStandOffPx };
      const otherGatesOpen = gates.map(g => ({ ...g, isOpen: g !== gate }));
      expect(returnToSite(waiting, map.zones, otherGatesOpen, false)).toEqual(waiting);
      const open = gates.map(g => ({ ...g, isOpen: g === gate }));
      const inside = { x, y: r.y - DOORS.returnStandOffPx };
      expect(returnToSite(waiting, map.zones, open, false)).toEqual(inside);
      expect(returnToSite({ x, y: r.y + 3 }, map.zones, open, false)).toEqual(inside);
      expect(returnToSite(inside, map.zones, open, false)).toBeUndefined();
      const grid = new NavGrid(map.widthPx, map.heightPx, map.walls);
      grid.setDynamicBlockers(gates.map(g => g.rect));
      expect(grid.hasClearLine(x, waiting.y, x, inside.y)).toBe(false);
      grid.setDynamicBlockers(open.filter(g => !g.isOpen).map(g => g.rect));
      expect(grid.hasClearLine(x, waiting.y, x, inside.y)).toBe(true);
      expect(returnToSite(waiting, map.zones, gates, true)?.x).toBe(shutter.x + shutter.width / 2);
    });
  }
);

it('only holds an occupied threshold and never renews the grace on each frame', () => {
  const gate = { id: 'fire', kind: 'smokers' as const, x: 100, y: 200, width: 80, height: 40 };
  expect(guardCrossing({ x: 140, y: 246 }, gate)).toBe(true);
  expect(guardCrossing({ x: 140, y: 250 }, gate)).toBe(false);
  const end = holdForCrossing(100, false, true, undefined);
  expect(end).toBe(100 + DOORS.crossingGraceMs);
  expect(holdForCrossing(300, false, true, end)).toBe(end);
  expect(holdForCrossing(400, false, false, end)).toBeUndefined();
  expect(holdForCrossing(500, true, true, end)).toBeUndefined();
});

it.each(['smokers', 'shutter'] as const)('%s countdown ends exactly when the door opens', kind => {
  for (const now of [0, 2100, 18000, 59000]) {
    const delay = nextOpeningMs(kind, now);
    if (delay > 0) expect(openTimeLeft(kind, now + delay - 1, false)).toBe(0);
    expect(openTimeLeft(kind, now + delay, false)).toBeGreaterThan(0);
  }
});
