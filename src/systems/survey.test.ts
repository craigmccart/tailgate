import { expect, it } from 'vitest';
import { bearingTo, surveyCamera } from './survey';
const map = { widthInPixels: 2432, heightInPixels: 1664, spawn: { x: 400, y: 1420 },
  objectives: [{ kind: 'plant', x: 2120, y: 540 }] };
it('frames the target, then the whole floor, then the starting position', () => {
  expect(surveyCamera(map, 0, true)).toMatchObject({x: 2120, y: 540});
  const frame = surveyCamera(map, 0.5, true);
  expect(frame.zoom * map.heightInPixels).toBeLessThanOrEqual(438);
  expect(frame.zoom * map.widthInPixels).toBeLessThanOrEqual(916);
  expect(surveyCamera(map, 1, true)).toMatchObject(map.spawn);
  expect(surveyCamera(map, 0, false)).toEqual(surveyCamera(map, 1, false));
});

it('reports the direction in screen coordinates and recognises arrival', () => {
  expect(bearingTo(map.spawn, map.objectives[0])).toBe('HEAD NORTH-EAST');
  expect(bearingTo(map.objectives[0], map.spawn)).toBe('HEAD SOUTH-WEST');
  expect(bearingTo(map.spawn, map.spawn)).toBe('IN REACH');
  expect(bearingTo(map.spawn, { x: 320, y: 1420 })).toBe('HEAD WEST');
  expect(bearingTo(map.spawn, { x: 350, y: 1420 })).toBe('HEAD WEST');
  expect(bearingTo(map.spawn, { x: 352, y: 1420 })).toBe('IN REACH');
});
