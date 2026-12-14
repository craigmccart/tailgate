import { dressWorkplaces } from './workplace';
import Phaser from 'phaser';
import {
  CONTACT_SHADOW,
  FLOOR_MATERIAL_KINDS,
  FLOOR_MATERIAL_SPECS,
  MATERIAL_RENDER,
  WALL_EXTRUSION,
  type FloorMaterialKind,
} from '../config/materials';
import {
  DECORATION_TREATMENTS,
  FLOOR_FALLBACK,
  FLOOR_TEXTURES,
  RENDER,
} from '../config/tiles';
import { FONTS, PALETTE } from '../config/palette';
import { getVenueVisualProfile, type VenueVisualProfile } from '../config/venueVisualProfiles';
import { FALLBACK_TINT, GRID_TINT, ZONE_TINT_ALPHA, ZONE_TINTS } from '../config/zones';
import {
  RENDERED_FLOOR_FALLBACK,
  RENDERED_ROUTE_FLOORS,
  RENDERED_WALLS,
  type RenderedFloorId,
} from '../config/renderedWorld';
import type { Rect } from '../systems/occlusion';
import type { BuildingMap, WallRect } from './BuildingMap';
import { renderedAssetById, renderedTextureKey, type RenderedManifest } from './renderedAssets';
import { getRenderedManifest } from './renderedLoader';
import { renderedFloorFor, worldTilePosition } from './tiling';
import {
  wallFaceRects,
  wallSideSegments,
  wallTopMaterial,
  type WallContext,
} from './wallFaces';
import type { DecorationPoint } from './mapPresentation';
import { legacyFlatMarking, type Marking } from './markings';
import { MarkingsRenderer } from './MarkingsRenderer';
import {
  decorationAngle,
  decorationScale,
  resolveDecoration,
  type DecorationDraw,
} from './decorationSource';
import {
  darkenColour,
  floorMaterialKey,
  lightenColour,
  paintFloorMaterial,
  paintPropContactGradient,
  paintWallContactGradient,
  propContactShadowSize,
  routeMaterialKind,
  zoneMaterialKind,
  PROP_CONTACT_TEXTURE_KEY,
  WALL_CONTACT_TEXTURE_KEY,
} from './materialTextures';

/** Spacing of the reference grid, matching the map's tile size. */
const GRID_STEP = 32;

/** The three shades one wall slab is built from, derived per venue profile. */
interface WallShades {
  topFace: number;
  highlight: number;
  southFace: number;
}

/** One rendered wall face: its texture, frame size and world rectangle. */
interface RenderedWallFace {
  key: string;
  rect: Rect;
  frameWidth: number;
  frameHeight: number;
}

/** A wall's rendered top face (null when the side strip takes it all) and side segments. */
interface RenderedWallFaces {
  top: RenderedWallFace | null;
  sides: RenderedWallFace[];
  scale: number;
}

/**
 * Draws each venue from credited tiles: circulation routes and zones use tiled
 * materials, walls use the venue profile, and furniture comes from map data.
 * The 32px reference grid is kept as a debug overlay, hidden by default and
 * toggled with toggleGrid().
 *
 * Phase 19 adds the depth pass on top of that: a seeded procedural grain over
 * every floor (materials.ts), an extruded read on every wall slab, and contact
 * shadows where walls and furniture meet the ground. All of it is baked or
 * drawn once at level load, and all of it sits below the lighting veil at depth
 * 25 so darkness still swallows it exactly as before.
 *
 * Depth order: route -5, route grain -4.5, floor 0, floor grain 0.5, wash 1,
 * light pools 2, route cues 3, floor markings 3.5, decals 4, wall drop shadow 9, wall contact
 * shadow 9.5, wall surface 10, wall extrusion 11, prop contact shadow 13.5,
 * prop silhouette 14, props 15, grid 20. Phase 24 rendered walls: plinth under
 * a "none" wall 10, top face 10, south side strip 10.1, doors stay at 11,
 * trim markings (door frames, wall signs) 11.5. The player (depth 40) stays above the
 * world.
 */
export class WorldRenderer {
  private readonly chairs: {
    x: number; y: number; offset: number; speed: number;
    parts: { image: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite; start: number }[];
  }[] = [];

  /** A light nudge on the castors, with no force applied to the player. */
  brushChairs(x: number, y: number, dtMs: number, enabled: boolean): void {
    const dt = Math.min(0.05, dtMs / 1000);
    for (const chair of this.chairs) {
      const dx = chair.x - x;
      const distance = Math.hypot(dx, chair.y - y);
      if (distance > 30 && chair.offset === 0) continue;
      const target = Math.sign(dx) * Math.max(0, 30 - distance) * 0.28;
      chair.speed += (target - chair.offset) * 125 * dt;
      chair.speed *= Math.exp(-12 * dt);
      chair.offset += chair.speed * dt;
      if (!enabled || (target === 0 && Math.abs(chair.offset) + Math.abs(chair.speed) < 0.05)) {
        chair.offset = chair.speed = 0;
      }
      for (const part of chair.parts) part.image.x = part.start + chair.offset;
    }
  }

  private readonly grid: Phaser.GameObjects.Graphics;
  private readonly litList: Phaser.GameObjects.GameObject[] = [];

  constructor(scene: Phaser.Scene, map: BuildingMap, levelId: string) {
    const profile = getVenueVisualProfile(levelId);
    WorldRenderer.ensureMaterialTextures(scene);
    this.drawRouteSurface(scene, map, profile);
    this.drawFloors(scene, map);
    this.drawLightPools(scene, map, profile);
    this.drawCirculationCues(scene, map, profile);
    new MarkingsRenderer(scene, WorldRenderer.collectMarkings(map));
    this.drawDecals(scene, map);
    this.drawWalls(scene, map, profile);
    this.drawProps(scene, map, profile);
    dressWorkplaces(scene, map.props);
    this.grid = this.drawGrid(scene, map);
  }


  /**
   * Phase 24: the rendered objects Light2D may light (P24-14): wall faces and
   * rendered props (not decals, not shadows). Never floors or markings.
   */
  get litObjects(): readonly Phaser.GameObjects.GameObject[] {
    return this.litList;
  }

  /**
   * Phase 24: the map's own markings plus the legacy flat sprites (signs, kerbs,
   * drains, vents, cable channels) converted to code-drawn markings (P24-7).
   */
  private static collectMarkings(map: BuildingMap): Marking[] {
    const converted = [
      ...map.props.map((prop) => legacyFlatMarking(prop, 'props')),
      ...map.decals.map((decal) => legacyFlatMarking(decal, 'decals')),
    ].filter((marking): marking is Marking => marking !== null);
    // A numbered bank of bays supersedes the original sparse parking labels.
    const banks = map.markings.filter(m => m.kind === 'parking_bay' && m.bays);
    const numbered = banks.filter(bank => map.markings.some(m =>
      m.kind === 'bay_number' && inside(bank, m)));
    function inside(bank: Marking, label: Marking): boolean {
      const x = label.x + label.width / 2;
      const y = label.y + label.height / 2;
      return x >= bank.x && x <= bank.x + bank.width && y >= bank.y && y <= bank.y + bank.height;
    }
    const markings = [...map.markings, ...converted].filter(m =>
      m.kind !== 'bay_number' || !numbered.some(bank => inside(bank, m)));
    for (const bank of numbered) {
      const count = bank.bays ?? 1;
      const width = bank.width / count;
      for (let i = 0; i < count; i++) {
        markings.push({ kind: 'bay_number', x: bank.x + i * width, y: bank.y + 16,
          width, height: 16, text: (bank.text ? bank.text + ' ' : '') + 'V-' + String(i + 1).padStart(2, '0') });
      }
    }
    return markings;
  }

  /** Show or hide the reference grid. Returns the new visibility. */
  toggleGrid(): boolean {
    this.grid.setVisible(!this.grid.visible);
    return this.grid.visible;
  }

  /**
   * Bakes every generated material once per session, guarded for scene restarts
   * the same way the lighting mask and the dust dot are. All of it is seeded, so
   * two runs of the same contract are pixel identical and nothing is generated
   * per frame.
   *
   * If a texture cannot be created (no canvas support) the key simply stays
   * missing and every caller below skips its overlay, which leaves the flat
   * Phase 10 floors and walls as the fallback rather than a broken frame.
   */
  private static ensureMaterialTextures(scene: Phaser.Scene): void {
    for (const kind of FLOOR_MATERIAL_KINDS) {
      const key = floorMaterialKey(kind);
      if (scene.textures.exists(key)) {
        continue;
      }
      const spec = FLOOR_MATERIAL_SPECS[kind];
      const texture = scene.textures.createCanvas(key, spec.size, spec.size);
      if (!texture) {
        continue;
      }
      paintFloorMaterial(texture.getContext(), spec);
      texture.refresh();
      // Left on the global nearest filter on purpose: the grain is pixel art
      // and must stay crisp against the Kenney tiles underneath.
    }

    if (!scene.textures.exists(WALL_CONTACT_TEXTURE_KEY)) {
      const { textureWidthPx, textureHeightPx } = CONTACT_SHADOW.wall;
      const strip = scene.textures.createCanvas(
        WALL_CONTACT_TEXTURE_KEY,
        textureWidthPx,
        textureHeightPx
      );
      if (strip) {
        paintWallContactGradient(strip.getContext(), textureWidthPx, textureHeightPx);
        strip.refresh();
        // Both contact shadows are
        // the exception: a stepped ramp would read as banding, not occlusion.
        strip.setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }

    if (!scene.textures.exists(PROP_CONTACT_TEXTURE_KEY)) {
      const size = CONTACT_SHADOW.prop.textureSizePx;
      const blob = scene.textures.createCanvas(PROP_CONTACT_TEXTURE_KEY, size, size);
      if (blob) {
        paintPropContactGradient(blob.getContext(), size);
        blob.refresh();
        blob.setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }
  }

  /**
   * Lays one surface's procedural grain over a rectangle of floor. The tile
   * position is aligned to world space so grout and panel seams run unbroken
   * from room to room instead of restarting at every zone boundary.
   */
  private addMaterialOverlay(
    scene: Phaser.Scene,
    kind: FloorMaterialKind,
    x: number,
    y: number,
    width: number,
    height: number,
    depth: number
  ): void {
    const key = floorMaterialKey(kind);
    if (!scene.textures.exists(key) || MATERIAL_RENDER.strength <= 0) {
      return;
    }
    const { size } = FLOOR_MATERIAL_SPECS[kind];
    const overlay = scene.add.tileSprite(x + width / 2, y + height / 2, width, height, key);
    overlay.setTilePosition(Phaser.Math.Wrap(x, 0, size), Phaser.Math.Wrap(y, 0, size));
    overlay.setAlpha(MATERIAL_RENDER.strength);
    overlay.setDepth(depth);
  }

  private drawRouteSurface(
    scene: Phaser.Scene,
    map: BuildingMap,
    profile: VenueVisualProfile
  ): void {
    const rendered = WorldRenderer.renderedFloorTexture(
      scene,
      RENDERED_ROUTE_FLOORS[profile.id] ?? RENDERED_FLOOR_FALLBACK
    );
    const route = scene.add.tileSprite(
      map.widthInPixels / 2,
      map.heightInPixels / 2,
      map.widthInPixels,
      map.heightInPixels,
      rendered?.key ?? profile.routeSurface.textureKey
    );
    if (rendered) {
      // Phase 24: the rendered floor, tiled in world space. Not on the lit
      // list: Light2D never lights floors (P24-14).
      WorldRenderer.anchorRenderedTiles(route, rendered, 0, 0);
    } else {
      route.setTileScale(profile.routeSurface.textureScale, profile.routeSurface.textureScale);
    }
    route.setTint(profile.routeSurface.colour);
    route.setAlpha(profile.routeSurface.alpha);
    route.setDepth(-5);

    // The circulation surface gets a material too, so the corridors between the
    // named zones are not the one flat area left in the building.
    this.addMaterialOverlay(
      scene,
      routeMaterialKind(profile.id),
      0,
      0,
      map.widthInPixels,
      map.heightInPixels,
      MATERIAL_RENDER.routeDepth
    );
  }

  /**
   * The loaded rendered floor texture for a floor id, with its frame size and
   * tile scale, or undefined when the manifest or the texture is missing (the
   * caller then draws the legacy floor unchanged).
   */
  private static renderedFloorTexture(
    scene: Phaser.Scene,
    floorId: RenderedFloorId
  ): { key: string; scale: number; frameWidth: number; frameHeight: number } | undefined {
    const manifest = getRenderedManifest(scene);
    if (!manifest || !renderedAssetById(manifest, floorId)) {
      return undefined;
    }
    const key = renderedTextureKey(floorId);
    if (!scene.textures.exists(key)) {
      return undefined;
    }
    const frame = scene.textures.getFrame(key);
    return {
      key,
      scale: 1 / manifest.renderPxPerGamePx,
      frameWidth: frame.width,
      frameHeight: frame.height,
    };
  }

  /** Scales a rendered floor to game size and anchors its tiles to world space. */
  private static anchorRenderedTiles(
    sprite: Phaser.GameObjects.TileSprite,
    rendered: { scale: number; frameWidth: number; frameHeight: number },
    left: number,
    top: number
  ): void {
    sprite.setTileScale(rendered.scale, rendered.scale);
    const position = worldTilePosition(
      left,
      top,
      rendered.scale,
      rendered.frameWidth,
      rendered.frameHeight
    );
    sprite.setTilePosition(position.x, position.y);
  }

  private drawCirculationCues(
    scene: Phaser.Scene,
    map: BuildingMap,
    profile: VenueVisualProfile
  ): void {
    const cues = scene.add.graphics().setDepth(3);
    cues.lineStyle(1, profile.routeSurface.edge.colour, profile.routeSurface.edge.alpha);
    for (const zone of map.zones) {
      cues.strokeRect(zone.x + 0.5, zone.y + 0.5, zone.width - 1, zone.height - 1);
    }

    cues.lineStyle(
      2,
      profile.routeSurface.threshold.colour,
      profile.routeSurface.threshold.alpha
    );
    for (const door of map.doors) {
      if (door.width >= door.height) {
        const y = door.y + door.height / 2;
        cues.lineBetween(door.x + 3, y, door.x + door.width - 3, y);
      } else {
        const x = door.x + door.width / 2;
        cues.lineBetween(x, door.y + 3, x, door.y + door.height - 3);
      }
    }
  }

  private drawFloors(scene: Phaser.Scene, map: BuildingMap): void {
    for (const zone of map.zones) {
      const cx = zone.x + zone.width / 2;
      const cy = zone.y + zone.height / 2;

      const rendered = WorldRenderer.renderedFloorTexture(scene, renderedFloorFor(zone.name));
      if (rendered) {
        // Phase 24: the rendered floor, untinted and tiled in world space so
        // neighbouring zones meet without a seam. Not on the lit list: Light2D
        // never lights floors (P24-14).
        const floor = scene.add.tileSprite(cx, cy, zone.width, zone.height, rendered.key);
        WorldRenderer.anchorRenderedTiles(floor, rendered, zone.x, zone.y);
        floor.setDepth(0);
      } else {
        const texture = FLOOR_TEXTURES[zone.name] ?? FLOOR_FALLBACK;
        const floor = scene.add.tileSprite(cx, cy, zone.width, zone.height, texture);
        floor.setTileScale(RENDER.tileScale, RENDER.tileScale);
        floor.setDepth(0);
      }

      // The room's material, under the colour wash below so the venue grading
      // still does the room-telling and this only adds surface.
      this.addMaterialOverlay(
        scene,
        zoneMaterialKind(zone.name),
        zone.x,
        zone.y,
        zone.width,
        zone.height,
        MATERIAL_RENDER.zoneDepth
      );

      // Subtle colour wash so each room still reads at a glance.
      const tint = ZONE_TINTS[zone.name] ?? FALLBACK_TINT;
      scene.add
        .rectangle(cx, cy, zone.width, zone.height, tint, ZONE_TINT_ALPHA)
        .setDepth(1);
    }
  }

  private drawLightPools(
    scene: Phaser.Scene,
    map: BuildingMap,
    profile: VenueVisualProfile
  ): void {
    for (const light of map.lights) {
      const treatment = profile.lightPools[light.kind] ?? profile.lightPools.pool;
      if (!treatment) {
        continue;
      }
      scene.add
        .ellipse(
          light.x + light.width / 2,
          light.y + light.height / 2,
          Math.max(24, light.width),
          Math.max(24, light.height),
          treatment.colour,
          treatment.alpha
        )
        .setDepth(2);
    }
  }

  private drawDecals(scene: Phaser.Scene, map: BuildingMap): void {
    const manifest = getRenderedManifest(scene);
    for (const decal of map.decals) {
      const draw = this.resolveOrWarn(scene, manifest, decal, 'decal');
      // Markings are drawn by MarkingsRenderer, with their text, so no sprite or label here.
      if (draw.kind === 'missing' || draw.kind === 'marking') continue;
      this.addDecorationSprite(scene, decal, draw, manifest, 4);
    }
  }

  /**
   * Phase 24: the rendered texture for a map prop or decal, else its legacy
   * texture, else nothing with the same warning as before, so Phaser never
   * draws its missing-texture box.
   */
  private resolveOrWarn(
    scene: Phaser.Scene,
    manifest: RenderedManifest | undefined,
    decoration: DecorationPoint,
    label: string
  ): DecorationDraw {
    const draw = resolveDecoration(decoration.key, {
      manifest,
      hasTexture: (key) => scene.textures.exists(key),
    });
    if (draw.kind === 'missing') {
      console.warn(`Unknown ${label} texture "${decoration.key}" at ${decoration.x},${decoration.y}`);
    }
    return draw;
  }

  private drawWalls(scene: Phaser.Scene, map: BuildingMap, profile: VenueVisualProfile): void {
    const shadows = scene.add.graphics().setDepth(9);
    const extrusion = scene.add.graphics().setDepth(WALL_EXTRUSION.depth);
    shadows.fillStyle(profile.wall.shadow.colour, profile.wall.shadow.alpha);

    // Every extrusion shade is derived from the venue's own wall edge colour, so
    // re-tinting a venue in venueVisualProfiles.ts carries straight through and
    // no new hue enters the palette.
    const shades: WallShades = {
      topFace: lightenColour(profile.wall.edge.colour, WALL_EXTRUSION.topFaceLighten),
      highlight: lightenColour(profile.wall.edge.colour, WALL_EXTRUSION.northHighlightLighten),
      southFace: darkenColour(profile.wall.edge.colour, WALL_EXTRUSION.southBandDarken),
    };

    const manifest = getRenderedManifest(scene);
    const ctx: WallContext = {
      levelId: profile.id,
      zones: map.zones,
      mapWidthPx: map.widthInPixels,
      mapHeightPx: map.heightInPixels,
      glassUsable:
        manifest !== undefined &&
        renderedAssetById(manifest, 'wall_glass_partition_top')?.frosted_opaque === true,
    };
    const plinth = scene.add.graphics().setDepth(RENDERED_WALLS.plinth.depth);
    plinth.fillStyle(RENDERED_WALLS.plinth.colour, RENDERED_WALLS.plinth.alpha);

    for (const wall of map.walls) {
      const cx = wall.x + wall.width / 2;
      const cy = wall.y + wall.height / 2;
      if (manifest && wall.material === 'none') {
        // Phase 24: racking or shelf rows already have props along them, so the
        // wall draws no face, only a dark plinth under the props (15) that
        // fills the gaps between racks so no floor shows through a row.
        if (map.props.some(p => p.key === 'env_van' && p.x === cx && p.y === cy)) continue;
        plinth.fillRect(wall.x, wall.y, wall.width, wall.height);
        continue;
      }
      const rendered = manifest ? WorldRenderer.renderedWallFaces(scene, wall, ctx, manifest) : undefined;
      shadows.fillRect(
        wall.x + profile.wall.shadow.offsetX,
        wall.y + profile.wall.shadow.offsetY,
        wall.width,
        wall.height
      );
      this.addWallContactShadow(scene, wall, profile);
      if (rendered) {
        this.drawRenderedWall(scene, rendered);
        continue;
      }
      const wallSurface = scene.add.tileSprite(
        cx,
        cy,
        wall.width,
        wall.height,
        profile.wall.defaultTextureKey
      );
      wallSurface.setTileScale(profile.wall.textureScale, profile.wall.textureScale);
      wallSurface.setDepth(10);
      WorldRenderer.extrudeWall(extrusion, wall, shades);
    }
  }

  /**
   * Phase 24: the rendered faces for one wall, or undefined when any texture it
   * needs is not loaded (the caller then draws the legacy wall unchanged).
   */
  private static renderedWallFaces(
    scene: Phaser.Scene,
    wall: WallRect,
    ctx: WallContext,
    manifest: RenderedManifest
  ): RenderedWallFaces | undefined {
    const topMaterial = wallTopMaterial(wall, ctx);
    if (!topMaterial) {
      return undefined;
    }
    const faces = wallFaceRects(wall, RENDERED_WALLS.sideHeightPx, RENDERED_WALLS.maxSideFraction);
    const top = faces.top
      ? WorldRenderer.renderedWallTexture(scene, `wall_${topMaterial}_top`, faces.top)
      : null;
    if (top === undefined) {
      return undefined;
    }
    const sides: RenderedWallFace[] = [];
    for (const segment of wallSideSegments(wall, ctx)) {
      const side = WorldRenderer.renderedWallTexture(scene, `wall_${segment.material}_side`, {
        x: segment.x,
        y: faces.side.y,
        width: segment.width,
        height: faces.side.height,
      });
      if (!side) {
        return undefined;
      }
      sides.push(side);
    }
    return { top, sides, scale: 1 / manifest.renderPxPerGamePx };
  }

  private static renderedWallTexture(
    scene: Phaser.Scene,
    id: string,
    rect: Rect
  ): RenderedWallFace | undefined {
    const key = renderedTextureKey(id);
    if (!scene.textures.exists(key)) {
      return undefined;
    }
    const frame = scene.textures.getFrame(key);
    return { key, rect, frameWidth: frame.width, frameHeight: frame.height };
  }

  /**
   * Draws a rendered wall: the top face tiled in world space, and each south
   * side segment with its tiles world-anchored along x and starting at the top
   * of the strip. No extrusion: the render already has its depth. The faces go
   * on the lit list for Light2D (P24-14).
   */
  private drawRenderedWall(scene: Phaser.Scene, faces: RenderedWallFaces): void {
    const { scale } = faces;
    const add = (face: RenderedWallFace, depth: number, anchorY: boolean): void => {
      const { rect } = face;
      const sprite = scene.add.tileSprite(
        rect.x + rect.width / 2,
        rect.y + rect.height / 2,
        rect.width,
        rect.height,
        face.key
      );
      sprite.setTileScale(scale, scale);
      const position = worldTilePosition(rect.x, rect.y, scale, face.frameWidth, face.frameHeight);
      sprite.setTilePosition(position.x, anchorY ? position.y : 0);
      sprite.setDepth(depth);
      this.litList.push(sprite);
    };
    if (faces.top) {
      add(faces.top, RENDERED_WALLS.depthTop, true);
    }
    for (const side of faces.sides) {
      add(side, RENDERED_WALLS.depthSide, false);
    }
  }

  /**
   * Gives one wall slab its fake third dimension. The light is treated as
   * coming from the north: the top face lifts a shade, the north and west lips
   * catch a 1px highlight, and the south face goes dark because that is the
   * side of the slab you would see if the camera tilted. Together they replace
   * the flat Phase 10 edge banding.
   */
  private static extrudeWall(
    g: Phaser.GameObjects.Graphics,
    wall: WallRect,
    shades: WallShades
  ): void {
    g.fillStyle(shades.topFace, WALL_EXTRUSION.topFaceAlpha);
    g.fillRect(wall.x, wall.y, wall.width, wall.height);

    // Clamped so a thin wall cannot end up as nothing but its own side face.
    const band = Math.min(WALL_EXTRUSION.southBandPx, wall.height);
    g.fillStyle(shades.southFace, WALL_EXTRUSION.southBandAlpha);
    g.fillRect(wall.x, wall.y + wall.height - band, wall.width, band);

    g.fillStyle(shades.highlight, WALL_EXTRUSION.northHighlightAlpha);
    g.fillRect(wall.x, wall.y, wall.width, Math.min(WALL_EXTRUSION.northHighlightPx, wall.height));
    g.fillStyle(shades.highlight, WALL_EXTRUSION.westHighlightAlpha);
    g.fillRect(wall.x, wall.y, Math.min(WALL_EXTRUSION.westHighlightPx, wall.width), wall.height);
  }

  /**
   * The ambient occlusion strip where a wall's south face meets the floor. This
   * is the tight dark contact line, distinct from the venue's offset drop
   * shadow underneath it, and it is what stops walls looking like stickers.
   */
  private addWallContactShadow(
    scene: Phaser.Scene,
    wall: WallRect,
    profile: VenueVisualProfile
  ): void {
    if (!scene.textures.exists(WALL_CONTACT_TEXTURE_KEY)) {
      return;
    }
    scene.add
      .image(wall.x, wall.y + wall.height, WALL_CONTACT_TEXTURE_KEY)
      .setOrigin(0, 0)
      .setDisplaySize(wall.width, CONTACT_SHADOW.wall.heightPx)
      .setTint(profile.wall.shadow.colour)
      .setAlpha(CONTACT_SHADOW.wall.alpha)
      .setDepth(CONTACT_SHADOW.wall.depth);
  }

  private drawProps(scene: Phaser.Scene, map: BuildingMap, profile: VenueVisualProfile): void {
    const manifest = getRenderedManifest(scene);
    for (const prop of map.props) {
      const draw = this.resolveOrWarn(scene, manifest, prop, 'prop');
      if (draw.kind === 'missing' || draw.kind === 'marking') continue;
      // The silhouette drop shadow follows whichever sprite draws (P24-16):
      // same texture, scale and angle, offset by the venue profile.
      const shadow = scene.add
        .sprite(
          prop.x + profile.propShadow.offsetX,
          prop.y + profile.propShadow.offsetY,
          draw.key
        )
        .setScale(decorationScale(draw, prop, manifest?.renderPxPerGamePx ?? 1))
        .setAngle(decorationAngle(draw, prop))
        .setTint(profile.propShadow.colour)
        .setAlpha(profile.propShadow.alpha * prop.alpha)
        .setDepth(14);
      const sprite = this.addDecorationSprite(scene, prop, draw, manifest, 15);
      if (draw.kind === 'rendered') {
        this.litList.push(sprite);
      }
      const contact = this.addPropContactShadow(scene, prop, sprite, profile);
      if (prop.key === 'env_chair') {
        const images = contact ? [sprite, shadow, contact] : [sprite, shadow];
        this.chairs.push({
          x: prop.x, y: prop.y, offset: 0, speed: 0,
          parts: images.map(image => ({ image, start: image.x })),
        });
      }
    }
  }

  /**
   * The soft blob that grounds a piece of furniture, the same read the
   * characters already get from ART.shadow. It sits under the silhouette drop
   * shadow rather than replacing it: the silhouette gives the prop its cast
   * direction, this gives it weight. It follows the prop's rotation so a turned
   * desk still sits in its own footprint. Decals are floor markings painted on
   * the ground, so they deliberately get none.
   */
  private addPropContactShadow(
    scene: Phaser.Scene,
    prop: DecorationPoint,
    sprite: Phaser.GameObjects.Sprite,
    profile: VenueVisualProfile
  ): Phaser.GameObjects.Image | undefined {
    if (!scene.textures.exists(PROP_CONTACT_TEXTURE_KEY)) {
      return;
    }
    const { width, height } = propContactShadowSize(
      sprite.displayWidth,
      sprite.displayHeight
    );
    return scene.add
      .image(
        prop.x,
        prop.y + sprite.displayHeight * CONTACT_SHADOW.prop.offsetFactor,
        PROP_CONTACT_TEXTURE_KEY
      )
      .setDisplaySize(width, height)
      .setAngle(sprite.angle)
      .setTint(profile.propShadow.colour)
      .setAlpha(CONTACT_SHADOW.prop.alpha * prop.alpha)
      .setDepth(CONTACT_SHADOW.prop.depth);
  }

  private addDecorationSprite(
    scene: Phaser.Scene,
    decoration: DecorationPoint,
    draw: Extract<DecorationDraw, { kind: 'rendered' | 'legacy' }>,
    manifest: RenderedManifest | undefined,
    depth: number
  ): Phaser.GameObjects.Sprite {
    // Treatments were tuned for the legacy 16 px art, so they apply to it only.
    // Legacy art keeps hard pixel edges; rendered art filters linearly.
    const treatment = draw.kind === 'legacy' ? DECORATION_TREATMENTS[draw.key] : undefined;
    if (draw.kind === 'legacy') {
      scene.textures.get(draw.key).setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
    const sprite = scene.add
      .sprite(decoration.x, decoration.y, draw.key)
      .setScale(decorationScale(draw, decoration, manifest?.renderPxPerGamePx ?? 1))
      .setAngle(decorationAngle(draw, decoration))
      .setAlpha(decoration.alpha * (treatment?.alpha ?? 1))
      .setDepth(depth);
    if (treatment?.tintMode === 'fill') {
      sprite.setTintFill(treatment.colour);
    } else if (treatment) {
      sprite.setTint(treatment.colour);
    }
    if (decoration.label) {
      scene.add
        .text(decoration.x, decoration.y, decoration.label, {
          fontFamily: FONTS.mono,
          fontSize: '11px',
          color: PALETTE.text,
          stroke: PALETTE.base,
          strokeThickness: 2,
        })
        .setOrigin(0.5)
        .setAngle(decoration.rotation)
        .setAlpha(decoration.alpha)
        .setDepth(depth + 0.1);
    }
    // Returned so callers that need the on-screen size, such as the prop
    // contact shadow, do not have to recompute the scaling.
    return sprite;
  }

  private drawGrid(scene: Phaser.Scene, map: BuildingMap): Phaser.GameObjects.Graphics {
    const g = scene.add.graphics().setDepth(20);
    g.lineStyle(1, GRID_TINT, 0.5);
    for (let x = 0; x <= map.widthInPixels; x += GRID_STEP) {
      g.lineBetween(x, 0, x, map.heightInPixels);
    }
    for (let y = 0; y <= map.heightInPixels; y += GRID_STEP) {
      g.lineBetween(0, y, map.widthInPixels, y);
    }
    g.setVisible(false);
    return g;
  }
}
