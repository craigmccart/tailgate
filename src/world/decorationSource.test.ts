import { describe, expect, it } from 'vitest';
import manifestRaw from '../../public/assets/rendered/manifest.json?raw';
import { RENDERED_PROP_ROTATION_OFFSET_DEG } from '../config/renderedWorld';
import { decorationAngle, decorationScale, resolveDecoration } from './decorationSource';
import type { DecorationPoint } from './mapPresentation';
import { parseRenderedManifest } from './renderedAssets';

const manifest = parseRenderedManifest(JSON.parse(manifestRaw));
const point = (key: string, scale = 1, rotation = 0): DecorationPoint => ({ key, x: 0, y: 0, rotation, scale, alpha: 1 });
const all = () => true;

describe('decoration source', () => {
  it('draws a rendered prop at its manifest size and ignores the legacy scale', () => {
    const draw = resolveDecoration('env_chair', { manifest, hasTexture: all });
    expect(draw).toMatchObject({ kind: 'rendered', key: 'r_chair_desk', width: 76 / 3, height: 24 });
    expect(decorationScale(draw, point('env_chair', 0.22), 3)).toBeCloseTo(1 / 3);
  });
  it('adds the per-name rotation offset to the map angle', () => {
    const draw = resolveDecoration('env_chair', { manifest, hasTexture: all });
    expect(decorationAngle(draw, point('env_chair', 1, 180))).toBe(180 + (RENDERED_PROP_ROTATION_OFFSET_DEG.env_chair ?? 0));
    expect(decorationAngle({ kind: 'legacy', key: 'env_chair' }, point('env_chair', 1, 90))).toBe(90);
  });
  it('keeps rack and shelf offsets to half turns', () => {
    for (const n of ['prop_server', 'prop_server_alt', 'prop_shelf', 'prop_crate']) {
      expect((RENDERED_PROP_ROTATION_OFFSET_DEG[n] ?? 0) % 180).toBe(0);
    }
  });
  it("keeps today's size for a legacy fallback", () => {
    const draw = resolveDecoration('env_chair', { manifest, hasTexture: (k) => k === 'env_chair' });
    expect(draw).toEqual({ kind: 'legacy', key: 'env_chair' });
    expect(decorationScale(draw, point('env_chair', 0.22), 3)).toBeCloseTo(0.44);
  });
  it('hands the legacy flat sprites to the markings layer', () => {
    expect(resolveDecoration('env_kerb', { manifest, hasTexture: all })).toEqual({ kind: 'marking' });
    expect(resolveDecoration('env_sign_panel', { manifest: undefined, hasTexture: () => false })).toEqual({ kind: 'marking' });
  });
  it('never asks Phaser for a texture it does not have', () => {
    expect(resolveDecoration('env_sofa', { manifest, hasTexture: () => false })).toEqual({ kind: 'missing' });
    expect(resolveDecoration('prop_desk', { manifest: undefined, hasTexture: (k) => k === 'prop_desk' }).kind).toBe('legacy');
  });
});
