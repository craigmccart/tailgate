import Phaser from 'phaser';
import { OPERATIVE } from '../config/kiosk';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getActiveLevelId, getLevels, initLevelRegistry } from '../state/levels';
import { hasSavedProgress } from '../state/progress';
import { MenuController } from '../ui/MenuController';
import { badgeIssued } from '../ui/operative';
import { drawOperativePhoto, loadOperativePortrait } from '../ui/operativePhoto';
import { fadeIn, fadeToScene } from '../ui/transitions';
import { fitUiCamera } from '../ui/uiCamera';

const ROWS = { x: 215, top: 306, rowHeight: 41, width: 250, labelSize: 18 };

/** The visitor terminal sits over a separate, non-interactive view of the office. */
export class MenuScene extends Phaser.Scene {
  private menu!: MenuController;
  private selection!: Phaser.GameObjects.Rectangle;
  constructor() { super('menu'); }

  preload(): void {
    this.load.json('levels', 'data/levels.json');
    loadOperativePortrait(this);
  }

  create(): void {
    fitUiCamera(this);
    initLevelRegistry(this.cache.json.get('levels'));
    this.scene.launch('site-view', { kiosk: true });
    this.events.once('shutdown', () => this.scene.stop('site-view'));
    const issued = badgeIssued(getActiveLevelId(), hasSavedProgress());
    const { amber, text, base } = PALETTE_HEX;
    const label = (x: number, y: number, value: string, size = 12, accent = false) =>
      this.add.text(x, y, value, { fontFamily: FONTS.mono, fontSize: size + 'px',
        color: accent ? PALETTE.amber : PALETTE.text }).setOrigin(0, 0.5);

    // Fade the site image into the left edge of the terminal.
    if (!this.textures.exists('kiosk-falloff')) {
      const strip = this.textures.createCanvas('kiosk-falloff', 960, 4);
      if (strip) {
        const ctx = strip.context;
        const wash = ctx.createLinearGradient(0, 0, 960, 0);
        wash.addColorStop(0, '#0e1116');
        wash.addColorStop(0.34, '#0e1116fa');
        wash.addColorStop(0.59, '#0e111623');
        wash.addColorStop(1, '#0e111620');
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, 960, 4);
        strip.refresh();
      }
    }
    this.add.image(480, 270, 'kiosk-falloff').setDisplaySize(960, 540);
    this.add.rectangle(480, 23, 960, 46, base);
    this.add.rectangle(480, 46, 960, 1, text, 0.22);
    for (let i = 0; i < 3; i++) {
      this.add.rectangle(52 + i * 7, 23, 4, 15, amber).setRotation(0.32);
    }
    label(84, 23, 'MERIDIAN   /   VISITOR SIGN-IN', 12);
    label(737, 23, 'AFTER HOURS    18:40', 12, true);
    this.add.text(46, 130, 'TAILGATE', { fontFamily: FONTS.display, fontSize: '100px',
      color: PALETTE.amber }).setOrigin(0, 0.5);
    label(52, 197, 'PHYSICAL SECURITY ASSESSMENT', 14);
    this.add.rectangle(52, 231, 307, 1, text, 0.3).setOrigin(0);
    label(52, 252, OPERATIVE.badgeName + '   /   BADGE  ' + (issued ? OPERATIVE.badgeId : 'NONE ISSUED'));
    this.selection = this.add.rectangle(204, ROWS.top, 304, 38, amber, 0.11).setStrokeStyle(1, amber, 0.75);
    this.menu = new MenuController(this, [
      { kind: 'action', label: 'SELECT ENGAGEMENT', onSelect: () => fadeToScene(this, 'contracts') },
      { kind: 'action', label: 'SETTINGS', onSelect: () => {
        this.scene.launch('settings', { returnScene: 'menu' });
        this.scene.pause();
      } },
    ], ROWS);

    // Frame the actual map behind the kiosk like an access-control monitor.
    const corners = this.add.graphics().lineStyle(2, text, 0.73);
    for (const x of [478, 920]) for (const y of [75, 420]) {
      corners.lineBetween(x, y, x + (x === 478 ? 20 : -20), y);
      corners.lineBetween(x, y, x, y + (y === 75 ? 20 : -20));
    }
    this.add.rectangle(615, 107, 240, 31, base, 0.91);
    label(508, 107, 'CAM 03    /    ' + getLevels()[0].name, 13);
    if (issued) {
      this.add.rectangle(768, 350, 266, 112, base, 0.96).setStrokeStyle(1, text, 0.55);
      drawOperativePhoto(this, { ...OPERATIVE.photo.kiosk, cx: 682, cy: 350 });
      label(738, 322, 'VISITOR', 12, true);
      label(738, 350, OPERATIVE.badgeName, 18);
      label(738, 380, OPERATIVE.badgeId);
    }
    this.add.rectangle(480, 491, 960, 98, base);
    this.add.rectangle(480, 442, 960, 1, text, 0.3);
    const controls = [
      ['MOVE', 'Left stick  /  WASD'], ['CREEP', 'Light push  /  Shift'],
      ['RUN', 'Full push  /  C'], ['INTERACT', 'A  /  E'],
      ['THROW COIN', 'R-stick + RT  /  Click'],
    ];
    controls.forEach(([action, input], i) => {
      const x = [52, 244, 442, 610, 738][i];
      label(x, 474, action, 12, true);
      label(x, 499, input, 12);
    });
    fadeIn(this);
  }

  update(): void {
    this.menu.update(this.input.gamepad?.getPad(0));
    this.selection.y = ROWS.top + ROWS.rowHeight * this.menu.selectedIndex;
  }
}
