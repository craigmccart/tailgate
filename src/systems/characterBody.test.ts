import { describe, expect, it } from 'vitest';
import buildingCStaffRaw from '../../public/data/building-c/staff.json?raw';
import dataCentreStaffRaw from '../../public/data/data-centre/staff.json?raw';
import warehouseStaffRaw from '../../public/data/warehouse/staff.json?raw';
import { CHARACTER_BODIES } from '../config/characters';
import { bodyCircle, characterBodyFor, staffBodyRadiusPx } from './characterBody';

const STAFF_FILES: readonly (readonly [string, string, Readonly<Record<string, number>>])[] = [
  ['building-c', buildingCStaffRaw, { receptionist: 6.9564, clerk: 7.5888, 'late-shift': 7.5888, courier: 6.9564 }],
  ['data-centre', dataCentreStaffRaw, { secops: 6.9564, engineer: 7.5888, 'late-shift': 7.5888, courier: 6.9564 }],
  [
    'warehouse',
    warehouseStaffRaw,
    { clocker: 6.9564, picker1: 7.5888, picker2: 6.9564, supervisor: 7.5888, 'late-shift': 7.5888, courier: 7.5888 },
  ],
];

describe('character bodies', () => {
  it("reproduces today's legacy circle exactly", () => {
    const c = bodyCircle(CHARACTER_BODIES.player.bodyRadiusPx, 0.62, 35, 43);
    expect(c.radius).toBeCloseTo(11.9, 6);
    expect(c.offsetX).toBeCloseTo(5.6, 6);
    expect(c.offsetY).toBeCloseTo(9.6, 6);
    expect(c.radius * 0.62).toBeCloseTo(Math.min(35, 43) * 0.34 * 0.62, 9);
  });

  it.each([
    ['guard', 36],
    ['staff_a', 33],
    ['staff_b', 36],
  ] as const)('%s keeps its Phase 23 body radius', (key, frameW) => {
    expect(CHARACTER_BODIES[key].bodyRadiusPx).toBeCloseTo(frameW * 0.34 * 0.62, 9);
  });

  it('keeps the same world radius and a centred body at the rendered scale', () => {
    const c = bodyCircle(7.5888, 1 / 3, 192, 192);
    expect(c.radius / 3).toBeCloseTo(7.5888, 9);
    expect(c.offsetX).toBeCloseTo(96 - 22.7664, 9);
    expect(c.offsetY).toBeCloseTo(c.offsetX, 9);
  });

  it.each(STAFF_FILES)("%s: every staff member keeps today's body", (_site, raw, expected) => {
    const defs = (JSON.parse(raw) as { staff: { id: string; sprite: string }[] }).staff;
    expect(defs.length).toBe(Object.keys(expected).length);
    for (const def of defs) expect(staffBodyRadiusPx(def)).toBeCloseTo(expected[def.id] ?? NaN, 9);
  });

  it("gives an unknown key staff_b's body", () => {
    expect(characterBodyFor('nobody')).toEqual(CHARACTER_BODIES.staff_b);
    expect(characterBodyFor('staff_hivis')).toEqual(CHARACTER_BODIES.staff_b);
  });
});
