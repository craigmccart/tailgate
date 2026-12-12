import { RENDERED_ASSETS } from '../config/renderedWorld';

/**
 * Phase 24: the rendered asset registry. Pure, no Phaser, so it is tested in
 * node. It reads the render manifest (public/assets/rendered/manifest.json),
 * maps legacy prop and sprite names to rendered assets, and works out which
 * files one site needs and which of those are not loaded yet.
 */

export type ManifestKind = 'prop' | 'floor' | 'wall_top' | 'wall_side' | 'character_sheet';

const KINDS: readonly ManifestKind[] = ['prop', 'floor', 'wall_top', 'wall_side', 'character_sheet'];

export interface ManifestAsset {
  id: string;
  kind: ManifestKind;
  file: string;
  normal: string;
  px: readonly [number, number];
  sites?: readonly string[];
  game_prop?: string;
  game_sprite?: string | null;
  material?: string;
  game_wall_material?: string;
  frame_px?: readonly [number, number];
  frames?: number;
  animation?: string;
  frosted_opaque?: boolean;
}

export interface RenderedManifest {
  renderPxPerGamePx: number;
  assets: readonly ManifestAsset[];
}

export interface RenderedLoad {
  key: string;
  type: 'image' | 'spritesheet';
  url: string;
  normalUrl?: string;
  frameWidth?: number;
  frameHeight?: number;
}

function isPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === 'number' && n > 0);
}

/** Reads the raw manifest JSON. Throws an Error naming the first missing or bad field. */
export function parseRenderedManifest(raw: unknown): RenderedManifest {
  const root = (raw ?? {}) as { scale?: { render_px_per_game_px?: unknown }; assets?: unknown };
  const ratio = root.scale?.render_px_per_game_px;
  if (typeof ratio !== 'number' || !(ratio > 0)) {
    throw new Error('Rendered manifest: missing scale.render_px_per_game_px');
  }
  if (!Array.isArray(root.assets)) {
    throw new Error('Rendered manifest: missing assets');
  }
  const assets = root.assets.map((entry: unknown, index: number): ManifestAsset => {
    const asset = (entry ?? {}) as Partial<ManifestAsset>;
    const where = `assets[${index}]`;
    if (typeof asset.id !== 'string' || asset.id === '') throw new Error(`Rendered manifest: missing ${where}.id`);
    if (!KINDS.includes(asset.kind as ManifestKind)) throw new Error(`Rendered manifest: missing ${where}.kind`);
    if (typeof asset.file !== 'string') throw new Error(`Rendered manifest: missing ${where}.file`);
    if (typeof asset.normal !== 'string') throw new Error(`Rendered manifest: missing ${where}.normal`);
    if (!isPair(asset.px)) throw new Error(`Rendered manifest: missing ${where}.px`);
    if (asset.kind === 'character_sheet' && !isPair(asset.frame_px)) {
      throw new Error(`Rendered manifest: missing ${where}.frame_px`);
    }
    return asset as ManifestAsset;
  });
  return { renderPxPerGamePx: ratio, assets };
}

export function renderedTextureKey(id: string): string {
  return RENDERED_ASSETS.keyPrefix + id;
}

/** World-pixel display size: one frame for sheets, else the whole picture, divided by the render ratio. */
export function gameSizeOf(asset: ManifestAsset, manifest: RenderedManifest): { width: number; height: number } {
  const [w, h] = asset.frame_px ?? asset.px;
  return { width: w / manifest.renderPxPerGamePx, height: h / manifest.renderPxPerGamePx };
}

export function renderedAssetById(manifest: RenderedManifest, id: string): ManifestAsset | undefined {
  return manifest.assets.find((asset) => asset.id === id);
}

/** The first rendered prop that replaces the legacy prop name, if any. */
export function renderedPropFor(manifest: RenderedManifest, gameProp: string): ManifestAsset | undefined {
  return manifest.assets.find((asset) => asset.kind === 'prop' && asset.game_prop === gameProp);
}

/** The idle, walk and run sheets rendered for one game sprite name. */
export function characterSheetsFor(
  manifest: RenderedManifest,
  gameSprite: string,
): Partial<Record<'idle' | 'walk' | 'run', ManifestAsset>> {
  const sheets: Partial<Record<'idle' | 'walk' | 'run', ManifestAsset>> = {};
  for (const asset of manifest.assets) {
    if (asset.kind !== 'character_sheet' || asset.game_sprite !== gameSprite) continue;
    const animation = asset.animation;
    if ((animation === 'idle' || animation === 'walk' || animation === 'run') && !sheets[animation]) {
      sheets[animation] = asset;
    }
  }
  return sheets;
}

function wantedOnSite(
  asset: ManifestAsset,
  input: { levelId: string; characterSprites: readonly string[] },
): boolean {
  switch (asset.kind) {
    case 'prop':
      return asset.sites === undefined || asset.sites.includes(input.levelId);
    case 'floor':
    case 'wall_top':
    case 'wall_side':
      return true;
    case 'character_sheet':
      return typeof asset.game_sprite === 'string' && input.characterSprites.includes(asset.game_sprite);
  }
}

/**
 * Everything one site needs: its props (or props with no site list), every
 * floor, every wall face and the named characters' sheets. Normal maps pair
 * only with props, wall faces and sheets (Light2D never lights floors).
 */
export function siteLoadList(
  manifest: RenderedManifest,
  input: { levelId: string; characterSprites: readonly string[]; withNormals: boolean },
): RenderedLoad[] {
  const loads: RenderedLoad[] = [];
  for (const asset of manifest.assets) {
    if (!wantedOnSite(asset, input)) continue;
    const load: RenderedLoad = {
      key: renderedTextureKey(asset.id),
      type: asset.kind === 'character_sheet' ? 'spritesheet' : 'image',
      url: RENDERED_ASSETS.baseUrl + asset.file,
    };
    if (input.withNormals && asset.kind !== 'floor') {
      load.normalUrl = RENDERED_ASSETS.baseUrl + asset.normal;
    }
    if (asset.kind === 'character_sheet' && asset.frame_px) {
      load.frameWidth = asset.frame_px[0];
      load.frameHeight = asset.frame_px[1];
    }
    loads.push(load);
  }
  return loads;
}

/** The loads whose texture is not in the texture manager yet (a restart queues none). */
export function pendingLoads(list: readonly RenderedLoad[], hasTexture: (key: string) => boolean): RenderedLoad[] {
  return list.filter((load) => !hasTexture(load.key));
}
