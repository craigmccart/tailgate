import Phaser from 'phaser';
import { RENDER } from '../config/tiles';
import { bodyCircle } from '../systems/characterBody';
import { legacyCharacterTexture, sheetsFromManifest, type CharacterSheets } from '../systems/characterSheets';
import { getRenderedManifest } from '../world/renderedLoader';

/** A character sprite, the scale it draws at and its rendered sheets (none on the legacy path). */
export interface CharacterSprite {
  sprite: Phaser.Physics.Arcade.Sprite;
  baseScale: number;
  sheets: CharacterSheets | undefined;
}

/** The rendered sheets for a game sprite name, if this site loaded them. */
export function loadedSheetsFor(scene: Phaser.Scene, gameSprite: string): CharacterSheets | undefined {
  const manifest = getRenderedManifest(scene);
  if (!manifest) return undefined;
  return sheetsFromManifest(manifest, gameSprite, (key) => scene.textures.exists(key));
}

/**
 * Phase 24: creates a character's physics sprite. With rendered sheets loaded
 * it starts on the idle sheet's first frame at the manifest's scale (P24-4);
 * otherwise it falls back to the legacy texture at the old scale, with a
 * warning, never Phaser's missing-texture box. Either way the circle body has
 * the same world radius (G1) and sits centred in the frame.
 */
export function createCharacterSprite(
  scene: Phaser.Scene,
  x: number,
  y: number,
  gameSprite: string,
  bodyRadiusPx: number
): CharacterSprite {
  const manifest = getRenderedManifest(scene);
  const sheets = loadedSheetsFor(scene, gameSprite);
  let sprite: Phaser.Physics.Arcade.Sprite;
  let baseScale: number;
  if (manifest && sheets) {
    baseScale = 1 / manifest.renderPxPerGamePx;
    sprite = scene.physics.add.sprite(x, y, sheets.idle.key, 0);
  } else {
    if (manifest) console.warn(`Rendered sheets for "${gameSprite}" are not loaded; legacy art.`);
    baseScale = RENDER.playerScale;
    sprite = scene.physics.add.sprite(x, y, legacyCharacterTexture(gameSprite));
  }
  sprite.setScale(baseScale);
  const frameW = sheets ? sheets.idle.framePx : sprite.width;
  const frameH = sheets ? sheets.idle.framePx : sprite.height;
  const body = bodyCircle(bodyRadiusPx, baseScale, frameW, frameH);
  sprite.setCircle(body.radius, body.offsetX, body.offsetY);
  return { sprite, baseScale, sheets };
}
