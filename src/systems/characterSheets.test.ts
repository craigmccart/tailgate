import { describe, expect, it } from 'vitest';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import buildingCStaffRaw from '../../public/data/building-c/staff.json?raw';
import dataCentreStaffRaw from '../../public/data/data-centre/staff.json?raw';
import warehouseStaffRaw from '../../public/data/warehouse/staff.json?raw';
import { CHARACTER_BODIES, LEGACY_CHARACTER_TEXTURE } from '../config/characters';
import { IMAGE_ASSETS } from '../config/tiles';
import { parseRenderedManifest } from '../world/renderedAssets';
import { bodyCircle } from './characterBody';
import { sheetForGait, sheetsFromManifest } from './characterSheets';

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const loaded = () => true;
const SPRITES = ['player', 'player_hivis', 'guard', 'staff_a', 'staff_b', 'staff_hivis'];

describe('character sheets', () => {
  it.each(SPRITES)('%s has idle and walk sheets of one cell size', (sprite) => {
    const s = sheetsFromManifest(manifest, sprite, loaded)!;
    expect(s).toBeDefined();
    const cells = new Set([s.idle, s.walk, s.run].filter(Boolean).map((r) => r!.framePx));
    expect(cells.size).toBe(1);
  });

  it('swapping sheets or outfit never moves the body', () => {
    const plain = sheetsFromManifest(manifest, 'player', loaded)!;
    const vest = sheetsFromManifest(manifest, 'player_hivis', loaded)!;
    const circles = [plain.idle, plain.walk, plain.run!, vest.idle, vest.walk, vest.run!].map((r) =>
      bodyCircle(CHARACTER_BODIES.player.bodyRadiusPx, 1 / 3, r.framePx, r.framePx)
    );
    expect(new Set(circles.map((c) => `${c.radius},${c.offsetX},${c.offsetY}`)).size).toBe(1);
  });

  it('runs on the run sheet where there is one and walks otherwise', () => {
    expect(sheetForGait(sheetsFromManifest(manifest, 'guard', loaded)!, 'run').key).toBe('r_guard_run');
    expect(sheetForGait(sheetsFromManifest(manifest, 'staff_a', loaded)!, 'run').key).toBe('r_staff_a_walk');
  });

  it('falls back to the legacy sprite when a sheet is not loaded', () => {
    expect(sheetsFromManifest(manifest, 'guard', (k) => k !== 'r_guard_walk')).toBeUndefined();
  });

  it('has a loaded legacy texture for every character sprite any site names', () => {
    const legacy = new Set(Object.keys(IMAGE_ASSETS));
    const named = [buildingCStaffRaw, dataCentreStaffRaw, warehouseStaffRaw].flatMap((r) =>
      (JSON.parse(r) as { staff: { sprite: string }[] }).staff.map((s) => s.sprite)
    );
    for (const s of ['player', 'player_hivis', 'guard', ...named]) {
      expect(legacy.has(LEGACY_CHARACTER_TEXTURE[s as keyof typeof LEGACY_CHARACTER_TEXTURE]), s).toBe(true);
    }
  });

  it('puts the warehouse pickers in hi-vis and keeps everyone else as they were', () => {
    const staff = (JSON.parse(warehouseStaffRaw) as { staff: { id: string; sprite: string }[] }).staff;
    expect(Object.fromEntries(staff.map((s) => [s.id, s.sprite]))).toEqual({
      clocker: 'staff_a',
      picker1: 'staff_hivis',
      picker2: 'staff_hivis',
      supervisor: 'staff_b',
      'late-shift': 'staff_b',
      courier: 'staff_hivis',
    });
  });
});
