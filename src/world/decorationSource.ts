import { RENDERED_PROP_ROTATION_OFFSET_DEG } from '../config/renderedWorld';
import { RENDER } from '../config/tiles';
import type { DecorationPoint } from './mapPresentation';
import { isLegacyFlatKey } from './markings';
import { gameSizeOf, renderedPropFor, renderedTextureKey, type RenderedManifest } from './renderedAssets';

/**
 * Phase 24: which texture a map prop or decal draws with (P24-6). Pure, no
 * Phaser, so it is tested in node. A rendered prop draws at its manifest size
 * whatever the map's legacy `scale` says; when its texture is not loaded for
 * this site the legacy texture draws as today; when neither exists nothing
 * draws, so Phaser never shows its missing-texture box. A legacy flat sprite
 * (sign, kerb, drain, vent, cable channel) is a code-drawn marking instead
 * (P24-7), whatever textures exist.
 */
export type DecorationDraw =
  | { kind: 'rendered'; key: string; width: number; height: number; angleOffsetDeg: number }
  | { kind: 'legacy'; key: string }
  | { kind: 'marking' }
  | { kind: 'missing' };

export function resolveDecoration(
  name: string,
  ctx: { manifest: RenderedManifest | undefined; hasTexture: (key: string) => boolean },
): DecorationDraw {
  if (isLegacyFlatKey(name)) return { kind: 'marking' };
  const asset = ctx.manifest ? renderedPropFor(ctx.manifest, name) : undefined;
  if (asset && ctx.manifest) {
    const key = renderedTextureKey(asset.id);
    if (ctx.hasTexture(key)) {
      const { width, height } = gameSizeOf(asset, ctx.manifest);
      return { kind: 'rendered', key, width, height, angleOffsetDeg: RENDERED_PROP_ROTATION_OFFSET_DEG[name] ?? 0 };
    }
  }
  if (ctx.hasTexture(name)) return { kind: 'legacy', key: name };
  return { kind: 'missing' };
}

/** Sprite scale: a third for a render (its manifest size), today's legacy scale otherwise. */
export function decorationScale(draw: DecorationDraw, point: DecorationPoint, renderPxPerGamePx: number): number {
  if (draw.kind === 'rendered') return 1 / renderPxPerGamePx;
  return RENDER.propScale * point.scale;
}

/** Sprite angle in Phaser's clockwise degrees: the map's rotation plus any per-name render offset. */
export function decorationAngle(draw: DecorationDraw, point: DecorationPoint): number {
  if (draw.kind === 'rendered') {
    const offset = point.key === 'env_chair' && point.rotation === 0
      ? ((Math.floor(point.x / 45) % 5) - 2) * 7 : 0;
    return point.rotation + draw.angleOffsetDeg + offset;
  }
  return point.rotation;
}
