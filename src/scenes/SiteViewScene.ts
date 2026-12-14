import { readController } from '../input/controller';
import Phaser from 'phaser';
import { IMAGE_ASSETS } from '../config/tiles';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getActiveLevel, type LevelDef } from '../state/levels';
import { getSettings } from '../state/settings';
import { resetMission } from '../state/mission';
import { resetRunStats } from '../state/runStats';
import { SURVEY_MS, surveyCamera } from '../systems/survey';
import { BuildingMap } from '../world/BuildingMap';
import { WorldRenderer } from '../world/WorldRenderer';
import { loadedSheetsFor } from '../entities/characterSprite';
import type { StaffDef } from '../entities/Staff';
import type { GuardDef } from '../systems/GuardRoster';
import { getRenderedManifest, queueRenderedAssets } from '../world/renderedLoader';
import { onUiResize, uiZoomOf } from '../ui/uiCamera';
import { fadeIn, fadeOutThen } from '../ui/transitions';

export function motionAllowed(): boolean {
  return getSettings().screenEffects && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A camera-only copy of the real map. No mission, detection, input or physics systems run here. */
export class SiteViewScene extends Phaser.Scene {
  private level!: LevelDef;
  private map!: BuildingMap;
  private elapsed = 0;
  private leaving = false;
  private armed = false;
  private skipKeys: Phaser.Input.Keyboard.Key[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private title?: Phaser.GameObjects.Text;

  constructor() { super('site-view'); }

  init(): void {
    this.level = getActiveLevel();
    this.elapsed = 0;
    this.leaving = false;
    this.armed = false;
    this.labels = [];
    this.title = undefined;
  }

  preload(): void {
    const level = this.level;
    this.load.tilemapTiledJSON('map:' + level.id, level.map);
    this.load.json('staff:' + level.id, level.staff);
    this.load.json('guards:' + level.id, level.guards);
    for (const [key, path] of Object.entries(IMAGE_ASSETS)) this.load.image(key, path);
    queueRenderedAssets(this, { levelId: level.id, staffDataKey: 'staff:' + level.id,
      withNormals: import.meta.env.DEV });
  }

  create(): void {
    this.map = new BuildingMap(this, 'map:' + this.level.id);
    new WorldRenderer(this, this.map, this.level.id);
    this.add.rectangle(0, 0, this.map.widthInPixels, this.map.heightInPixels, 0x09182d, 0.32)
      .setOrigin(0).setDepth(21);
    this.skipKeys = ['ENTER', 'SPACE', 'ESC'].flatMap(key => this.input.keyboard?.addKey(key) ?? []);
    this.populateSite();
    this.surveyOverlay();
    this.input.once('pointerdown', () => this.finish());
    this.frame();
    fadeIn(this);
  }

  /** Show the crew at their first stops without starting patrols or the clock. */
  private populateSite(): void {
    const manifest = getRenderedManifest(this);
    if (manifest) {
      const { guards } = this.cache.json.get('guards:' + this.level.id) as { guards: GuardDef[] };
      const { staff } = this.cache.json.get('staff:' + this.level.id) as { staff: StaffDef[] };
      for (const person of [...guards, ...staff]) {
        const [at, next] = person.route;
        const sheets = loadedSheetsFor(this, 'sprite' in person ? person.sprite : 'guard');
        if (!at || !sheets) continue;
        this.add.image(at.x, at.y, sheets.idle.key, 0).setDepth(22)
          .setScale(1 / manifest.renderPxPerGamePx)
          .setRotation(next ? Math.atan2(next.y - at.y, next.x - at.x) : 0);
      }
    }
    const label = (x: number, y: number, text: string) => {
      this.labels.push(this.add.text(x, y, text, {
        fontFamily: FONTS.display, fontSize: '16px', color: '#eef3f8',
        backgroundColor: '#101821e8', padding: { x: 8, y: 3 },
      }).setOrigin(0.5, 1).setDepth(23).setResolution(2));
    };
    for (const point of this.map.objectives) {
      if (point.kind !== 'photo') label(point.x, point.y - 32, point.kind === 'plant' ? 'Target rack' : point.id);
    }
    if (this.level.requiredPhotos) {
      for (const point of this.map.objectives) {
        if (point.kind === 'photo') label(point.x, point.y - 32, point.id === 'workstation' ? 'Screen' : 'Password note');
      }
    }
    for (const door of this.map.doors) {
      if (door.kind === 'badge' && door.id !== 'reception') continue;
      const name = door.kind === 'badge' ? 'Badge gate' : door.kind === 'shutter' ? 'Loading bay' : 'Fire door';
      label(door.x + door.width / 2, door.y - 18, name);
    }
  }

  private surveyOverlay(): void {
    const world = this.children.list.slice();
    const overlay = this.cameras.add();
    overlay.ignore(world);
    const fit = () => {
      overlay.setSize(this.scale.width, this.scale.height).setZoom(uiZoomOf(this)).centerOn(480, 270);
    };
    fit();
    this.scale.on('resize', fit);
    this.events.once('shutdown', () => this.scale.off('resize', fit));
    const style = { fontFamily: FONTS.mono, fontSize: '14px', color: PALETTE.text };
    const header = this.add.rectangle(480, 23, 960, 46, PALETTE_HEX.base);
    this.add.text(24, 14, this.level.client + '    /    ' + this.level.name, style);
    this.add.text(936, 14, 'SITE SURVEY', { ...style, color: PALETTE.amber }).setOrigin(1, 0);
    const footer = this.add.rectangle(480, 515, 960, 50, PALETTE_HEX.base);
    onUiResize(this, extra => {
      header.setDisplaySize(960 + extra * 2, 46);
      footer.setDisplaySize(960 + extra * 2, 50);
    });
    this.title = this.add.text(24, 506, '', style);
    this.add.text(936, 506, 'A  /  ENTER  /  CLICK    SKIP', style).setOrigin(1, 0).setInteractive();
    this.cameras.main.ignore(this.children.list.slice(world.length));
  }

  update(_now: number, delta: number): void {
    if (this.leaving) return;
    this.elapsed += delta;
    this.frame();
    const down = this.skipKeys.some(key => key.isDown) || readController(this)?.A;
    if (!down) this.armed = true;
    if ((this.armed && down) || this.elapsed >= (motionAllowed() ? SURVEY_MS : 3100)) this.finish();
  }

  private frame(): void {
    const camera = this.cameras.main;
    const zoom = uiZoomOf(this);
    const progress = this.elapsed / SURVEY_MS;
    const motion = motionAllowed();
    const view = surveyCamera(this.map, progress, motion);
    camera.setZoom(zoom * view.zoom).centerOn(view.x, view.y);
    const opacity = motion ? Phaser.Math.Clamp(Math.min(progress - 0.31, 0.7 - progress) * 10, 0, 1) : 1;
    for (const label of this.labels) label.setScale(1 / view.zoom).setAlpha(opacity);
    this.title?.setText(!motion || (progress > 0.3 && progress < 0.66) ? 'SURVEY   /   CHOOSE YOUR ROUTE'
      : progress <= 0.3 ? 'TARGET   /   ' + (this.level.venue?.plantTarget ?? this.level.scope).toUpperCase() : 'ARRIVAL   /   RETURN HERE TO LEAVE');
  }

  private finish(): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeOutThen(this, () => {
      resetMission(this.level.id);
      resetRunStats();
      this.scene.start('building');
    });
  }
}
