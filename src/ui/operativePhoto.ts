import Phaser from 'phaser';
import { OPERATIVE } from '../config/kiosk';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { portraitAvailable, portraitPlacement, type PhotoRect } from './operative';

/**
 * Queues the operative's portrait, but only when the file existed at build or
 * dev-server start and it is not already cached. Without the file nothing is
 * requested, so there is never a 404 to decode.
 */
export function loadOperativePortrait(scene: Phaser.Scene): void {
  if (!portraitAvailable() || scene.textures.exists(OPERATIVE.portrait.key)) return;
  scene.load.image(OPERATIVE.portrait.key, OPERATIVE.portrait.path);
}

/**
 * Draws the operative's photo in a 4:5 frame: the portrait, centre-cropped and
 * smoothly filtered, under a thin frame line; or, with no portrait loaded, the
 * NO PHOTO box. The objects are added to the scene's display list only; the
 * caller places them (for example in the pause card's container).
 */
export function drawOperativePhoto(
  scene: Phaser.Scene,
  rect: PhotoRect
): Array<Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.Text> {
  const { cx, cy, w, h } = rect;
  const key = OPERATIVE.portrait.key;
  if (scene.textures.exists(key)) {
    const texture = scene.textures.get(key);
    // The game runs pixelArt, so a photo must opt into smooth filtering.
    texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const source = texture.getSourceImage();
    const place = portraitPlacement(source.width, source.height, rect);
    const image = scene.add
      .image(place.x, place.y, key)
      .setOrigin(0.5)
      .setCrop(place.crop.x, place.crop.y, place.crop.w, place.crop.h)
      .setScale(place.scale);
    const frame = scene.add.rectangle(cx, cy, w, h).setStrokeStyle(1, PALETTE_HEX.text, 0.5);
    return [image, frame];
  }
  return [
    scene.add.rectangle(cx, cy, w, h, 0x0e1116).setStrokeStyle(1, PALETTE_HEX.text, 0.5),
    scene.add
      .text(cx, cy, 'NO\nPHOTO', {
        fontFamily: FONTS.mono,
        fontSize: '11px',
        color: PALETTE.text,
        align: 'center',
      })
      .setOrigin(0.5),
  ];
}
