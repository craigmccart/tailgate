import Phaser from 'phaser';
import { IMAGE_ASSETS } from '../config/tiles';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getActiveLevel, getLevels, type LevelDef } from '../state/levels';
import { getSettings } from '../state/settings';
import { resetMission } from '../state/mission';
import { resetRunStats } from '../state/runStats';
import { SURVEY_MS, surveyCamera, type Position } from '../systems/survey';
import { BuildingMap } from '../world/BuildingMap';
import { WorldRenderer } from '../world/WorldRenderer';
import { queueRenderedAssets } from '../world/renderedLoader';
import { uiZoomOf } from '../ui/uiCamera';
import { fadeIn, fadeOutThen } from '../ui/transitions';

export function motionAllowed(): boolean {
  return getSettings().screenEffects && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** A camera-only copy of the real map. No mission, detection, input or physics systems run here. */
export class SiteViewScene extends Phaser.Scene {
  private level!: LevelDef;
  private map!: BuildingMap;
  private kiosk = false;
  private elapsed = 0;
  private leaving = false;
  private armed = false;
  private skipKeys: Phaser.Input.Keyboard.Key[] = [];
  private title?: Phaser.GameObjects.Text;
  private patrol?: Phaser.GameObjects.Sprite;
  private route: Position[] = [];
  private beam?: Phaser.GameObjects.Graphics;

  constructor() { super('site-view'); }

  init(data: { kiosk?: boolean }): void {
    this.kiosk = !!data.kiosk;
    this.level = this.kiosk ? getLevels()[0] : getActiveLevel();
    this.elapsed = 0;
    this.leaving = false;
    this.armed = false;
    this.patrol = undefined;
    this.title = undefined;
    this.beam = undefined;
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
    if (this.kiosk) {
      this.scene.sendToBack();
      this.route = this.cache.json.get('guards:' + this.level.id)?.guards?.[0]?.route ?? [];
      if (this.route.length >= 2 && this.textures.exists('r_guard_walk')) {
        this.beam = this.add.graphics().setDepth(22);
        this.patrol = this.add.sprite(0, 0, 'r_guard_walk').setScale(1 / 3).setDepth(23);
      }
    } else {
      this.skipKeys = ['ENTER', 'SPACE', 'ESC'].flatMap(key => this.input.keyboard?.addKey(key) ?? []);
      this.surveyOverlay();
      this.input.once('pointerdown', () => this.finish());
    }
    this.frame();
    fadeIn(this);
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
    this.add.rectangle(480, 23, 960, 46, PALETTE_HEX.base);
    this.add.text(24, 14, this.level.client + '    /    ' + this.level.name, style);
    this.add.text(936, 14, 'SITE SURVEY', { ...style, color: PALETTE.amber }).setOrigin(1, 0);
    this.add.rectangle(480, 515, 960, 50, PALETTE_HEX.base);
    this.title = this.add.text(24, 506, '', style);
    this.add.text(936, 506, 'A  /  ENTER  /  CLICK    SKIP', style).setOrigin(1, 0).setInteractive();
    this.cameras.main.ignore(this.children.list.slice(world.length));
  }

  update(_now: number, delta: number): void {
    if (this.leaving) return;
    if (motionAllowed() || !this.kiosk) this.elapsed += delta;
    this.frame();
    if (this.kiosk) return;
    const down = this.skipKeys.some(key => key.isDown) || this.input.gamepad?.getPad(0)?.A;
    if (!down) this.armed = true;
    if ((this.armed && down) || this.elapsed >= (motionAllowed() ? SURVEY_MS : 3100)) this.finish();
  }

  private frame(): void {
    const camera = this.cameras.main;
    const zoom = uiZoomOf(this);
    if (this.kiosk) {
      const t = this.elapsed / 1000;
      const [a, b] = this.route;
      if (!a || !b) return;
      const mid = (a.x + b.x) / 2;
      camera.setZoom(zoom * 1.52).centerOn(mid - 138 + 24 * Math.sin(t / 9), a.y);
      if (!this.patrol || !this.beam) return;
      const phase = t * 0.46 - 0.55;
      const x = mid + Math.sin(phase) * (b.x - a.x) * 0.18;
      const angle = Math.atan2(0.24, Math.cos(phase));
      this.patrol.setPosition(x, a.y).setRotation(angle).setFrame(Math.floor((x - mid + 1000) / 4) % 16);
      const beam = this.beam.clear().setPosition(x, a.y).setRotation(angle);
      for (let i = 1; i <= 12; i++) {
        beam.fillStyle(0xffecc5, 0.027).slice(0, 0, 14 + i * 12, -0.39, 0.39).fillPath();
      }
      return;
    }
    const progress = this.elapsed / SURVEY_MS;
    const motion = motionAllowed();
    const view = surveyCamera(this.map, progress, motion);
    camera.setZoom(zoom * view.zoom).centerOn(view.x, view.y);
    this.title?.setText(!motion || (progress > 0.3 && progress < 0.66) ? 'SURVEY   /   CHOOSE YOUR ROUTE'
      : progress <= 0.3 ? 'TARGET   /   ' + (this.level.venue?.plantTarget ?? this.level.scope).toUpperCase() : 'ARRIVAL   /   RETURN HERE TO LEAVE');
  }

  private finish(): void {
    if (this.leaving || this.kiosk) return;
    this.leaving = true;
    fadeOutThen(this, () => {
      resetMission(this.level.id);
      resetRunStats();
      this.scene.start('building');
    });
  }
}
