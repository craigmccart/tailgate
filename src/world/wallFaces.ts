import { RENDERED_WALLS } from '../config/renderedWorld';
import type { Rect } from '../systems/occlusion';
import type { WallRect, ZoneRect } from './BuildingMap';

/**
 * Phase 24: rendered wall faces (P24-10). Pure, no Phaser, so it is tested in
 * node. Works out where a wall's top face and south side strip go (both inside
 * the collision rectangle) and which rendered material each one uses. Nothing
 * here touches collision, sight or the nav grid: it only decides what to draw.
 */

export type WallMaterial = 'office_plaster' | 'glass_partition' | 'warehouse_block' | 'data_hall_panel';
export type WallMaterialSetting = WallMaterial | 'none';

const SETTINGS: readonly WallMaterialSetting[] = [
  'office_plaster',
  'glass_partition',
  'warehouse_block',
  'data_hall_panel',
  'none',
];

/** Reads a wall's optional `material` property. Anything unknown is undefined. */
export function readWallMaterial(value: unknown): WallMaterialSetting | undefined {
  return SETTINGS.find((setting) => setting === value);
}

/**
 * Splits a wall into its south side strip (sideHeightPx tall, but never more
 * than maxSideFraction of the wall) and the top face above it. The top is null
 * when the side strip takes the whole wall.
 */
export function wallFaceRects(
  wall: Rect,
  sideHeightPx: number,
  maxSideFraction: number,
): { top: Rect | null; side: Rect } {
  const sideHeight = Math.min(sideHeightPx, wall.height * maxSideFraction);
  const topHeight = wall.height - sideHeight;
  return {
    top: topHeight > 0 ? { x: wall.x, y: wall.y, width: wall.width, height: topHeight } : null,
    side: { x: wall.x, y: wall.y + topHeight, width: wall.width, height: sideHeight },
  };
}

export interface WallContext {
  levelId: string;
  zones: readonly ZoneRect[];
  mapWidthPx: number;
  mapHeightPx: number;
  glassUsable: boolean;
}

function contains(rect: Rect, x: number, y: number): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function zonesBounds(zones: readonly ZoneRect[]): Rect | null {
  if (zones.length === 0) return null;
  const left = Math.min(...zones.map((z) => z.x));
  const top = Math.min(...zones.map((z) => z.y));
  const right = Math.max(...zones.map((z) => z.x + z.width));
  const bottom = Math.max(...zones.map((z) => z.y + z.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function probeIsOutside(x: number, y: number, ctx: WallContext, bounds: Rect | null): boolean {
  if (x < 0 || y < 0 || x >= ctx.mapWidthPx || y >= ctx.mapHeightPx) return true;
  if (ctx.zones.some((zone) => zone.exterior && contains(zone, x, y))) return true;
  // With no zones there is no zoned area to be outside of.
  return bounds !== null && !contains(bounds, x, y);
}

/**
 * True when either probe, probePx beyond the wall's north or south edge at its
 * centre x, is off the map, inside an exterior zone, or outside the bounding
 * box of all zones. An unzoned gap inside the building is not outside.
 */
export function isExteriorWall(wall: Rect, ctx: WallContext): boolean {
  const { probePx } = RENDERED_WALLS;
  const cx = wall.x + wall.width / 2;
  const bounds = zonesBounds(ctx.zones);
  return (
    probeIsOutside(cx, wall.y - probePx, ctx, bounds) ||
    probeIsOutside(cx, wall.y + wall.height + probePx, ctx, bounds)
  );
}

const VENUE_DEFAULT: Readonly<Record<string, WallMaterial>> = RENDERED_WALLS.venueDefault;
const ZONE_SIDE: Readonly<Record<string, WallMaterial>> = RENDERED_WALLS.zoneSideMaterial;

function venueDefault(levelId: string): WallMaterial {
  return VENUE_DEFAULT[levelId] ?? RENDERED_WALLS.fallbackMaterial;
}

/**
 * The override that applies, after the rules: none stays none, glass only
 * counts once the render is frosted and opaque, anything else is used as is.
 */
function effectiveOverride(wall: WallRect, ctx: WallContext): WallMaterialSetting | undefined {
  if (wall.material === 'glass_partition' && !ctx.glassUsable) return undefined;
  return wall.material;
}

/** The top face's material, or null for a `none` wall. */
export function wallTopMaterial(wall: WallRect, ctx: WallContext): WallMaterial | null {
  const override = effectiveOverride(wall, ctx);
  if (override === 'none') return null;
  if (override) return override;
  if (isExteriorWall(wall, ctx)) return RENDERED_WALLS.exteriorMaterial;
  return venueDefault(ctx.levelId);
}

/**
 * The south side strip as runs of one material, left to right, covering the
 * wall's whole width. Sampled every sampleStepPx, probePx below the south edge:
 * the last zone holding the sample picks the material, else the venue default.
 * A `none` wall has no segments.
 */
export function wallSideSegments(
  wall: WallRect,
  ctx: WallContext,
): { x: number; width: number; material: WallMaterial }[] {
  const override = effectiveOverride(wall, ctx);
  if (override === 'none') return [];
  const fixed: WallMaterial | undefined =
    override ?? (isExteriorWall(wall, ctx) ? RENDERED_WALLS.exteriorMaterial : undefined);
  if (fixed) return wall.width > 0 ? [{ x: wall.x, width: wall.width, material: fixed }] : [];

  const { sampleStepPx, probePx } = RENDERED_WALLS;
  const fallback = venueDefault(ctx.levelId);
  const y = wall.y + wall.height + probePx;
  const end = wall.x + wall.width;
  const segments: { x: number; width: number; material: WallMaterial }[] = [];
  for (let x = wall.x; x < end; x += sampleStepPx) {
    const width = Math.min(sampleStepPx, end - x);
    const sampleX = x + width / 2;
    let zone: ZoneRect | undefined;
    for (const candidate of ctx.zones) {
      if (contains(candidate, sampleX, y)) zone = candidate;
    }
    const material = (zone && ZONE_SIDE[zone.name]) ?? fallback;
    const last = segments[segments.length - 1];
    if (last && last.material === material) {
      last.width += width;
    } else {
      segments.push({ x, width, material });
    }
  }
  return segments;
}

/**
 * Along the wall's long axis (x when width >= height), the widest stretch of
 * the wall, ends included, that no overlapping footprint covers.
 */
export function widestUncoveredGapPx(wall: Rect, footprints: readonly Rect[]): number {
  const alongX = wall.width >= wall.height;
  const start = alongX ? wall.x : wall.y;
  const end = alongX ? wall.x + wall.width : wall.y + wall.height;
  const spans = footprints
    .filter(
      (f) =>
        f.x < wall.x + wall.width &&
        f.x + f.width > wall.x &&
        f.y < wall.y + wall.height &&
        f.y + f.height > wall.y,
    )
    .map((f) => ({
      from: Math.max(start, alongX ? f.x : f.y),
      to: Math.min(end, alongX ? f.x + f.width : f.y + f.height),
    }))
    .sort((a, b) => a.from - b.from);
  let widest = 0;
  let cursor = start;
  for (const span of spans) {
    if (span.from > cursor) widest = Math.max(widest, span.from - cursor);
    cursor = Math.max(cursor, span.to);
  }
  return Math.max(widest, end - cursor);
}
