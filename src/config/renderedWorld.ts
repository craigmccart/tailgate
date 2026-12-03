import type { WallMaterial } from '../world/wallFaces';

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

/**
 * Phase 24: rendered walls (P24-10). Both faces are drawn inside the wall's
 * collision rectangle, so what looks solid is solid.
 *  - sideHeightPx / maxSideFraction: the south side strip is this tall, but
 *    never more than this share of the wall's height; the top face is the rest.
 *  - sampleStepPx / probePx: the side strip's material is sampled every
 *    sampleStepPx along the south edge, probePx below it. probePx is also how
 *    far beyond the north and south edges the exterior test looks.
 *  - exteriorMaterial: top and side of every exterior wall.
 *  - fallbackMaterial: the venue default for a level with no entry below.
 *  - venueDefault: the top face (and the side when no zone says otherwise).
 *  - zoneSideMaterial: the side face for a wall whose south side faces this zone.
 *  - depthTop / depthSide: draw depths of the two faces (doors stay at 11).
 *  - plinth: the flat fill under a `material: "none"` wall (racking rows), below
 *    the props at 15, so the gaps between racks read as solid.
 *  - noneMaxGapPx: the widest stretch of a `none` wall its props may leave open.
 */
export const RENDERED_WALLS = {
  sideHeightPx: 11,
  maxSideFraction: 0.5,
  sampleStepPx: 8,
  probePx: 4,
  exteriorMaterial: 'warehouse_block',
  fallbackMaterial: 'office_plaster',
  venueDefault: {
    'building-c': 'office_plaster',
    'data-centre': 'data_hall_panel',
    warehouse: 'warehouse_block',
  },
  zoneSideMaterial: {
    serverRoom: 'data_hall_panel',
    hallA: 'data_hall_panel',
    hallB: 'data_hall_panel',
    cage: 'data_hall_panel',
    whCage: 'data_hall_panel',
  },
  depthTop: 10,
  depthSide: 10.1,
  plinth: { colour: 0x1a1d22, alpha: 1, depth: 10 },
  noneMaxGapPx: 16,
} as const satisfies {
  sideHeightPx: number;
  maxSideFraction: number;
  sampleStepPx: number;
  probePx: number;
  exteriorMaterial: WallMaterial;
  fallbackMaterial: WallMaterial;
  venueDefault: Readonly<Record<string, WallMaterial>>;
  zoneSideMaterial: Readonly<Record<string, WallMaterial>>;
  depthTop: number;
  depthSide: number;
  plinth: { colour: number; alpha: number; depth: number };
  noneMaxGapPx: number;
};

/**
 * Phase 24: extra rotation for a rendered prop, keyed by its legacy prop name,
 * in Phaser's clockwise degrees (P24-15: never copy a PIL angle across
 * unflipped). Added to the map's own rotation so a render faces the way the
 * legacy art did. Absent means 0. Racks, shelves and crates must stay at 0 or
 * 180: they cover `material: "none"` walls, measured unrotated.
 */
export const RENDERED_PROP_ROTATION_OFFSET_DEG: Readonly<Record<string, number>> = {};
