import { characterSheetsFor, renderedTextureKey, type ManifestAsset, type RenderedManifest } from '../world/renderedAssets';
import { LEGACY_CHARACTER_TEXTURE } from '../config/characters';
import type { Gait } from './walkCycle';

/**
 * Phase 24: which rendered sheets a character draws with (P24-2, P24-5).
 * Pure, so it is tested in node; the animator only draws what it returns.
 */

/** One loaded sprite sheet: its texture key, frame count and square cell size. */
export interface SheetRef {
  key: string;
  frames: number;
  framePx: number;
}

/** A character's idle and walk sheets, plus a run sheet where one was rendered. */
export interface CharacterSheets {
  idle: SheetRef;
  walk: SheetRef;
  run?: SheetRef;
}

function sheetRef(asset: ManifestAsset | undefined, hasTexture: (key: string) => boolean): SheetRef | undefined {
  if (!asset?.frame_px) return undefined;
  const key = renderedTextureKey(asset.id);
  if (!hasTexture(key)) return undefined;
  return { key, frames: Math.max(1, asset.frames ?? 1), framePx: asset.frame_px[0] };
}

/**
 * The rendered sheets for one game sprite, or undefined unless both idle and
 * walk are loaded (then the entity uses its legacy texture instead). A run
 * sheet that is missing or not loaded is simply left out.
 */
export function sheetsFromManifest(
  manifest: RenderedManifest,
  gameSprite: string,
  hasTexture: (key: string) => boolean
): CharacterSheets | undefined {
  const assets = characterSheetsFor(manifest, gameSprite);
  const idle = sheetRef(assets.idle, hasTexture);
  const walk = sheetRef(assets.walk, hasTexture);
  if (!idle || !walk) return undefined;
  const run = sheetRef(assets.run, hasTexture);
  return run ? { idle, walk, run } : { idle, walk };
}

/** The sheet for a gait. A character with no run sheet runs on its walk. */
export function sheetForGait(sheets: CharacterSheets, gait: Gait): SheetRef {
  switch (gait) {
    case 'idle':
      return sheets.idle;
    case 'walk':
      return sheets.walk;
    case 'run':
      return sheets.run ?? sheets.walk;
  }
}

/** The legacy texture for a game sprite name. An unknown name gets staff_b's, like its body. */
export function legacyCharacterTexture(gameSprite: string): string {
  return Object.prototype.hasOwnProperty.call(LEGACY_CHARACTER_TEXTURE, gameSprite)
    ? LEGACY_CHARACTER_TEXTURE[gameSprite as keyof typeof LEGACY_CHARACTER_TEXTURE]
    : LEGACY_CHARACTER_TEXTURE.staff_b;
}
