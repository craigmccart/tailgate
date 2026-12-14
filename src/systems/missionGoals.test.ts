import { describe, expect, it } from 'vitest';
import schedule from '../../public/data/levels.json';
import map from '../../public/maps/building-c.json';
import { bearingTo } from './survey';
import { atExit, inReach, missionGoals } from './missionGoals';

const layer = (name: string) => map.layers.find(l => l.name === name)!.objects;
const points = layer('objectives').map(({ name, type, x, y }) => ({ id: name, kind: type, x, y }));
const rack = points.find(p => p.kind === 'plant')!;
const photos = points.filter(p => p.kind === 'photo');
const van = layer('walls').find(p => p.name === 'van')!;
const required = schedule.levels[0].requiredPhotos!;

describe('Building C scope', () => {
  it('needs one photo, and guides the player to the closest choice after the probe', () => {
    expect(required).toBe(1);
    expect(photos).toHaveLength(2);
    for (const photo of photos) {
      const goals = missionGoals(points, required, { planted: true, photographed: [] }, photo);
      expect(goals.ready).toBe(false);
      expect(goals.target).toEqual(photo);
    }
  });

  it.each(photos)('can photograph $id from either side and behind its chair', (photo) => {
    expect(layer('props')).toContainEqual(expect.objectContaining({ name: 'prop_desk', x: photo.x, y: photo.y }));
    for (const [dx, dy] of [[0, 82], [-55, 0], [55, 0], [0, -38], [40, 36]]) {
      const player = { x: photo.x + dx, y: photo.y + dy };
      expect(inReach(player, photo, layer('walls'))).toBe(true);
      expect(bearingTo(player, photo, layer('walls'))).toBe('IN REACH');
    }
    expect(inReach({ x: photo.x, y: photo.y + 120 }, photo)).toBe(false);
  });

  it('blocks photos through walls or closed doors and keeps the original probe and practice ranges', () => {
    const photo = photos[0];
    const player = { x: photo.x, y: photo.y + 70 };
    const barrier = [{ x: photo.x - 20, y: photo.y + 30, width: 40, height: 10 }];
    expect(inReach(player, photo, barrier)).toBe(false);
    expect(bearingTo(player, photo, barrier)).toBe('HEAD NORTH');
    for (const kind of ['plant', 'practice']) expect(inReach(player, { ...photo, kind })).toBe(false);
  });

  it.each(photos)('accepts $id before or after the probe', ({ id }) => {
    const photographed = [id];
    expect(missionGoals(points, required, { planted: false, photographed }, van))
      .toMatchObject({ ready: false, target: rack });
    expect(missionGoals(points, required, { planted: true, photographed }, van))
      .toMatchObject({ ready: true, evidence: { done: 1, total: 2 } });
  });

  it('counts a second photo as extra evidence and ignores unknown findings', () => {
    expect(missionGoals(points, required, { planted: true, photographed: ['unknown'] }, van).ready).toBe(false);
    const both = missionGoals(points, required, { planted: true, photographed: photos.map(p => p.id) }, van);
    expect(both).toMatchObject({ ready: true, evidence: { done: 2 } });
  });

  it('accepts a return on either side of the van without extending the point exits', () => {
    expect(atExit(van, van.x - 30, van.y, 40)).toBe(true);
    expect(atExit(van, van.x + van.width + 30, van.y, 40)).toBe(true);
    expect(atExit(van, van.x, van.y - 41, 40)).toBe(false);
    expect(atExit({ x: 0, y: 0 }, 30, 30, 40)).toBe(false);
  });

  it('keeps photographs optional at the other sites', () => {
    for (const site of schedule.levels.slice(1)) {
      expect(missionGoals(points, site.requiredPhotos ?? 0, { planted: true, photographed: [] }, van).ready).toBe(true);
    }
  });
});
