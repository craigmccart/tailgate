import Phaser from 'phaser';
import { RENDERED_ASSETS } from '../config/renderedWorld';
import { parseRenderedManifest, pendingLoads, siteLoadList, type RenderedManifest } from './renderedAssets';

/**
 * Phase 24: the Phaser glue for the rendered asset registry. Every decision
 * (which files a site needs, which are already loaded) lives in the pure
 * renderedAssets module; this file only talks to Phaser's loader and caches.
 */

/** Parsed manifests, keyed by the cached raw JSON object, so each is parsed once. */
const parsedManifests = new WeakMap<object, RenderedManifest>();

/** The parsed render manifest, once it is in the JSON cache. Undefined before, or if it is malformed. */
export function getRenderedManifest(scene: Phaser.Scene): RenderedManifest | undefined {
  const raw: unknown = scene.cache.json.get(RENDERED_ASSETS.manifestKey);
  if (raw === undefined || raw === null || typeof raw !== 'object') return undefined;
  const known = parsedManifests.get(raw);
  if (known) return known;
  try {
    const manifest = parseRenderedManifest(raw);
    parsedManifests.set(raw, manifest);
    return manifest;
  } catch (error) {
    console.warn('Rendered manifest could not be read; legacy art only.', error);
    return undefined;
  }
}

/** The sprite names in a staff file, read defensively. */
function staffSpritesOf(data: unknown): string[] {
  const staff = (data as { staff?: unknown } | undefined)?.staff;
  if (!Array.isArray(staff)) return [];
  return staff
    .map((member: unknown) => (member as { sprite?: unknown } | undefined)?.sprite)
    .filter((sprite): sprite is string => typeof sprite === 'string');
}

/**
 * Queues the current site's rendered textures in this scene's preload. The
 * manifest is queued first; once both it and the staff file are in the JSON
 * cache (at once on a restart, where both are already cached, else on a later
 * filecomplete), only the textures not already loaded are queued.
 */
export function queueRenderedAssets(
  scene: Phaser.Scene,
  opts: { levelId: string; staffDataKey: string; withNormals: boolean },
): void {
  const { load } = scene;
  load.json(RENDERED_ASSETS.manifestKey, RENDERED_ASSETS.manifestUrl);

  let queued = false;
  const stopListening = (): void => {
    load.off(Phaser.Loader.Events.FILE_COMPLETE, tryQueue);
    load.off(Phaser.Loader.Events.COMPLETE, stopListening);
  };
  function tryQueue(): void {
    if (queued) return;
    const json = scene.cache.json;
    if (!json.exists(RENDERED_ASSETS.manifestKey) || !json.exists(opts.staffDataKey)) return;
    queued = true;
    stopListening();
    const manifest = getRenderedManifest(scene);
    if (!manifest) return;
    const characterSprites = [
      ...RENDERED_ASSETS.sharedCharacterSprites,
      ...staffSpritesOf(json.get(opts.staffDataKey)),
    ];
    const list = siteLoadList(manifest, {
      levelId: opts.levelId,
      characterSprites,
      withNormals: opts.withNormals,
    });
    for (const item of pendingLoads(list, (key) => scene.textures.exists(key))) {
      if (item.type === 'spritesheet') {
        load.spritesheet({
          key: item.key,
          url: item.url,
          normalMap: item.normalUrl,
          frameConfig: { frameWidth: item.frameWidth ?? 0, frameHeight: item.frameHeight ?? 0 },
        });
      } else {
        load.image(item.key, item.normalUrl ? [item.url, item.normalUrl] : item.url);
      }
    }
  }

  load.on(Phaser.Loader.Events.FILE_COMPLETE, tryQueue);
  load.once(Phaser.Loader.Events.COMPLETE, stopListening);
  tryQueue();
}

/** Rendered art is smooth, so every `r_` texture filters linearly whatever the game's pixelArt flag says. */
export function applyRenderedFilters(scene: Phaser.Scene): void {
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith(RENDERED_ASSETS.keyPrefix)) {
      scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
    }
  }
}
