import { expect, it } from 'vitest';
import building from '../../public/maps/building-c.json?raw';
import hall from '../../public/maps/data-centre.json?raw';
import dock from '../../public/maps/warehouse.json?raw';
import raw from '../../public/assets/rendered/manifest.json?raw';
import { IMAGE_ASSETS } from '../config/tiles';
import { textureFilterFor } from './textureFilters';
import { parseRenderedManifest, siteLoadList } from './renderedAssets';
import { resolveDecoration } from './decorationSource';

it('keeps fine patterns sharp while smoothing renders and light gradients', () => {
  const legacy = new Set(Object.keys(IMAGE_ASSETS));
  for (const key of ['r_guard_walk', 'r_desk', 'rackGlow', 'lightMask']) {
    expect(textureFilterFor(key, legacy)).toBe('linear');
  }
  for (const key of ['feedNoise', 'cctvNoise', 'rainStreak', 'mat_floor_tile', 'env_chair']) {
    expect(textureFilterFor(key, legacy)).toBe('nearest');
  }
});

it.each([['building-c', building], ['data-centre', hall], ['warehouse', dock]])(
  '%s has rendered art or drawn markings for every decoration', (levelId, map) => {
    const manifest = parseRenderedManifest(JSON.parse(raw));
    const keys = new Set(siteLoadList(manifest, {
      levelId, characterSprites: [], withNormals: false,
    }).map(load => load.key));
    for (const layer of JSON.parse(map).layers) {
      if (!['props', 'decals'].includes(layer.name)) continue;
      for (const { name } of layer.objects) {
        const draw = resolveDecoration(name, { manifest, hasTexture: key => keys.has(key) });
        expect(['rendered', 'marking'], name).toContain(draw.kind);
      }
    }
  }
);
