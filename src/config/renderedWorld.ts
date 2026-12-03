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

/**
 * Phase 24: the rendered floor drawn in each zone. Presentation only: the
 * gameplay floor (FloorMaterialKind, which sets footstep noise) is untouched.
 * Car parks get tarmac; data halls and server rooms get raised floor.
 */
export type RenderedFloorId =
  | 'floor_carpet'
  | 'floor_tile'
  | 'floor_concrete'
  | 'floor_tarmac'
  | 'floor_raised';

export const RENDERED_FLOORS: Readonly<Record<string, RenderedFloorId>> = {
  carPark: 'floor_tarmac',
  reception: 'floor_carpet',
  office: 'floor_carpet',
  securityOffice: 'floor_carpet',
  noc: 'floor_carpet',
  whOffice: 'floor_carpet',
  kitchen: 'floor_tile',
  lobby: 'floor_tile',
  corridor: 'floor_tile',
  whBreak: 'floor_tile',
  whLobby: 'floor_tile',
  maintenance: 'floor_concrete',
  loadingDock: 'floor_concrete',
  plantRoom: 'floor_concrete',
  loadingBay: 'floor_concrete',
  whDock: 'floor_concrete',
  whFloor: 'floor_concrete',
  serverRoom: 'floor_raised',
  hallA: 'floor_raised',
  hallB: 'floor_raised',
  cage: 'floor_raised',
  whCage: 'floor_raised',
};

/** The rendered floor under the circulation routes, by level id. */
export const RENDERED_ROUTE_FLOORS: Readonly<Record<string, RenderedFloorId>> = {
  'building-c': 'floor_tile',
  'data-centre': 'floor_tile',
  warehouse: 'floor_concrete',
};

/** Used for a zone or level with no entry above. */
export const RENDERED_FLOOR_FALLBACK: RenderedFloorId = 'floor_tile';
