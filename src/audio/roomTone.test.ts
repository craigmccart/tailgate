import { expect, it } from 'vitest';
import { roomLevels } from './roomTone';
import { mixVolume } from '../state/settings';

it('moves rain behind glass indoors and brings up the fans by the racks', () => {
  const yard = roomLevels('carPark', 'none', 0);
  const office = roomLevels('office', 'office', 0);
  const hall = roomLevels('hallB', 'server', 0);
  expect(yard['rain-yard']).toBeGreaterThan(office['rain-yard']);
  expect(office['rain-glass']).toBeGreaterThan(hall['rain-glass']);
  expect(hall.motor).toBeGreaterThan(office.motor);
  expect(yard.machinery).toBe(0);
  expect(roomLevels('hallA', 'server', 2).machinery).toBeGreaterThan(roomLevels('hallA', 'server', 1).machinery);
});
it('clamps saved channel volumes and permits silence', () => {
  expect([0, -1, 2, NaN, 0.6].map(mixVolume)).toEqual([0, 0, 1, 1, 0.6]);
});
