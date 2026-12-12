import { expect, it } from 'vitest';
import { openTimeLeft, shiftStop } from './shift';

it('starts closed and sends the late shift back before closing', () => {
  expect(openTimeLeft('smokers', 4999, false)).toBe(0);
  expect(openTimeLeft('smokers', 5000, false)).toBe(13000);
  expect(shiftStop(13000, 2900, false)).toBe(1);
  expect(shiftStop(2800, 2900, true)).toBe(0);
  expect(openTimeLeft('smokers', 18000, false)).toBe(0);
});

it('keeps anyone caught outside clear of a sealed door and deliveries running', () => {
  expect(openTimeLeft('smokers', 13000, true)).toBe(0);
  expect(shiftStop(0, 2900, true)).toBe(1);
  expect(shiftStop(0, 2900, false)).toBe(0);
  expect(openTimeLeft('shutter', 13000, true)).toBe(9000);
});
