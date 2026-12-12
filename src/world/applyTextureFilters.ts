import Phaser from 'phaser';
import { IMAGE_ASSETS } from '../config/tiles';
import { textureFilterFor } from './textureFilters';

export function installTextureFilters(textures: Phaser.Textures.TextureManager): void {
  const legacy = new Set(Object.keys(IMAGE_ASSETS));
  const apply = (key: string): void => {
    // Linear is the game default. Keep grain and legacy fallback tiles crisp.
    if (textureFilterFor(key, legacy) === 'nearest') {
      textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  };
  textures.getTextureKeys().forEach(apply);
  textures.on(Phaser.Textures.Events.ADD, apply);
}
