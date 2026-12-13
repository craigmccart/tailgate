import { RENDERED_FLOORS, RENDERED_FLOOR_FALLBACK, type RenderedFloorId } from '../config/renderedWorld';

/**
 * Phase 24: floor tiling anchored in world space. Pure, no Phaser.
 *
 * Phaser 3.90's TileSprite offsets its texture by tilePosition in unscaled
 * frame pixels, so a tile sprite whose top-left corner sits at (worldX, worldY)
 * with tile scale s lines up with the world grid when its tile position is
 * world / s, wrapped into one frame. Two zones drawn this way meet without a
 * seam at their shared edge.
 */

function wrap(value: number, size: number): number {
  const r = value % size;
  return r < 0 ? r + size : r;
}

export function worldTilePosition(
  worldX: number,
  worldY: number,
  tileScale: number,
  frameWidth: number,
  frameHeight: number,
): { x: number; y: number } {
  return {
    x: wrap(worldX / tileScale, frameWidth),
    y: wrap(worldY / tileScale, frameHeight),
  };
}

/** The rendered floor for a zone name, or the fallback for an unknown zone. */
export function renderedFloorFor(zoneName: string): RenderedFloorId {
  return RENDERED_FLOORS[zoneName] ?? RENDERED_FLOOR_FALLBACK;
}
