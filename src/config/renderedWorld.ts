/**
 * Phase 24: where the Blender-rendered art lives and how it is keyed.
 *  - manifestKey / manifestUrl: the JSON cache key and path of the render
 *    manifest, which lists every rendered asset, its size and the sites that use it.
 *  - baseUrl: the folder every manifest `file` path is relative to.
 *  - keyPrefix: every rendered texture key starts with this, so it can never
 *    collide with the legacy 16 px keys, which stay loaded as a fallback.
 *  - sharedCharacterSprites: character sheets every site loads, whatever its
 *    staff file says (the player, the player in hi-vis and the guard).
 */
export const RENDERED_ASSETS = {
  manifestKey: 'renderedManifest',
  manifestUrl: 'assets/rendered/manifest.json',
  baseUrl: 'assets/rendered/',
  keyPrefix: 'r_',
  sharedCharacterSprites: ['player', 'player_hivis', 'guard'],
} as const;
