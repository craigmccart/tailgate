import { describe, expect, it } from 'vitest';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { characterSheetsFor, gameSizeOf, parseRenderedManifest, pendingLoads, renderedPropFor, renderedTextureKey, siteLoadList } from './renderedAssets';

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const list = (levelId: string, withNormals = true) =>
  siteLoadList(manifest, { levelId, characterSprites: ['guard', 'staff_a'], withNormals });

describe('rendered asset registry', () => {
  it('reads the render scale', () => {
    expect(manifest.renderPxPerGamePx).toBe(3);
    expect(() => parseRenderedManifest({})).toThrow(/assets|scale/);
  });
  it('maps a legacy prop name to its render at a third of its pixel size', () => {
    const desk = renderedPropFor(manifest, 'prop_desk');
    expect(desk?.id).toBe('desk');
    expect(gameSizeOf(desk!, manifest)).toEqual({ width: 51, height: 29 });
    expect(renderedPropFor(manifest, 'env_chair')?.id).toBe('chair_desk');
    expect(renderedTextureKey('desk')).toBe('r_desk');
  });
  it('loads only the site props, every floor and wall, and only the named characters', () => {
    const keys = list('data-centre').map((l) => l.key);
    expect(keys).toContain('r_server_rack');
    expect(keys).not.toContain('r_conveyor');
    expect(keys).toContain('r_floor_tarmac');
    expect(keys).toContain('r_wall_warehouse_block_side');
    expect(keys).toContain('r_guard_walk');
    expect(keys).not.toContain('r_staff_b_walk');
  });
  it('pairs normals with props, walls and sheets, never floors', () => {
    const byKey = new Map(list('warehouse').map((l) => [l.key, l]));
    expect(byKey.get('r_shelf')?.normalUrl).toBe('assets/rendered/props/shelf_n.png');
    expect(byKey.get('r_floor_concrete')?.normalUrl).toBeUndefined();
    expect(list('warehouse', false).every((l) => l.normalUrl === undefined)).toBe(true);
  });
  it('loads sheets as spritesheets with the manifest cell', () => {
    const walk = list('building-c').find((l) => l.key === 'r_guard_walk');
    expect(walk).toMatchObject({ type: 'spritesheet', frameWidth: characterSheetsFor(manifest, 'guard').walk!.frame_px![0] });
  });
  it('queues nothing on a restart and only the new site on a site switch', () => {
    const first = list('building-c');
    const loaded = new Set(first.map((l) => l.key));
    expect(pendingLoads(first, (k) => loaded.has(k))).toEqual([]);
    const second = pendingLoads(list('data-centre'), (k) => loaded.has(k)).map((l) => l.key);
    expect(second).toContain('r_tank'); // sites: data-centre and warehouse only, before and after Task 3
    expect(second).not.toContain('r_desk');
  });
});
