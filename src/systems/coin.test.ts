import { expect, it } from 'vitest';
import { coinLanding, coinResponse } from './coin';
const wall = { x: 70, y: 10, width: 2, height: 60 };
const start = { x: 20, y: 40 };
const end = { x: 300, y: 40 };
it('uses the first solid surface and leaves the coin on the near side', () => {
  expect(coinLanding(start, end, [{ ...wall, x: 200 }, wall])).toEqual({ x: 67, y: 40 });
  expect(coinLanding(end, start, [wall])).toEqual({ x: 75, y: 40 });
  expect(coinLanding(start, {x: 70, y: 40}, [wall]).x).toBe(67);
});
it('covers door changes, diagonal contact, zero distance and a clear path', () => {
  expect(coinLanding(start, end, [])).toEqual(end);
  expect(coinLanding(start, start, [wall])).toEqual(start);
  expect(coinLanding(start, { x: 120, y: 80 }, [wall]).x).toBeLessThan(70);
  expect(coinLanding(start, { x: 120, y: 150 }, [wall]).x).toBe(120);
});
it('distinguishes an ignored coin from one or more responses', () => {
  expect(coinResponse(0)).toContain('NO GUARD');
  expect(coinResponse(1)).toContain('A GUARD');
  expect(coinResponse(2)).toContain('2 GUARDS');
});
