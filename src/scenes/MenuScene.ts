import { readController } from '../input/controller';
import Phaser from 'phaser';
import { OPERATIVE } from '../config/kiosk';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getActiveLevelId, initLevelRegistry } from '../state/levels';
import { hasSavedProgress, pendingCampaignAward } from '../state/progress';
import { MenuController } from '../ui/MenuController';
import { badgeIssued } from '../ui/operative';
import { drawOperativePhoto, loadOperativePortrait } from '../ui/operativePhoto';
import { fadeIn, fadeToScene } from '../ui/transitions';
import { arrivalBackdrop, fitUiCamera, onUiResize, sideSpace } from '../ui/uiCamera';
import { motionAllowed } from './SiteViewScene';

const ROWS = { x: 192, top: 296, rowHeight: 51, width: 260, labelSize: 21, buttons: true };

/** Permanent typography and controls stay sharp over the independently scaled site image. */
export class MenuScene extends Phaser.Scene {
  private menu!: MenuController;
  private rain!: Phaser.GameObjects.Graphics;
  private elapsed = 0;
  private arrow!: Phaser.GameObjects.Graphics;
  private controls!: Phaser.GameObjects.Container;
  private controllerStatus!: Phaser.GameObjects.Text;
  private padHeld = false;

  constructor() { super('menu'); }
  preload(): void {
    this.load.json('levels', 'data/levels.json');
    this.load.image('arrival', 'assets/arrival.png');
    loadOperativePortrait(this);
  }

  create(): void {
    fitUiCamera(this);
    initLevelRegistry(this.cache.json.get('levels'));
    if (pendingCampaignAward()) {
      this.scene.start('campaign', { next: 'menu' });
      return;
    }
    const issued = badgeIssued(getActiveLevelId(), hasSavedProgress());
    const { amber, text, base } = PALETTE_HEX;
    arrivalBackdrop(this);
    this.rain = this.add.graphics();
    const label = (x: number, y: number, value: string, size: number, display = false) =>
      this.add.text(x, y, value, { fontFamily: display ? FONTS.display : FONTS.mono,
        fontSize: size + 'px', color: PALETTE.text }).setOrigin(0, 0.5);

    const logo = this.add.graphics().fillStyle(amber);
    logo.fillRect(63, 43, 4, 21).fillRect(70, 43, 4, 15).fillRect(77, 43, 4, 9);
    label(94, 54, 'Physical security assessments', 16, true);
    label(63, 163, 'TAILGATE', 94, true).setLetterSpacing(1).setColor('#F2F3F3');
    label(65, 228, 'How far can a visitor get?', 18, true);

    this.menu = new MenuController(this, [
      { kind: 'action', label: 'Select engagement', onSelect: () => fadeToScene(this, 'contracts') },
      { kind: 'action', label: 'Settings', onSelect: () => {
        this.scene.launch('settings', { returnScene: 'menu' });
        this.scene.pause();
      } },
    ], ROWS);
    this.arrow = this.add.graphics().setDepth(6).lineStyle(2, base);
    this.arrow.lineBetween(0, 0, 16, 0).lineBetween(10, -6, 16, 0).lineBetween(10, 6, 16, 0);
    this.arrow.setPosition(285, ROWS.top);

    // The visitor strip persists across sessions once a job has been assessed.
    this.add.rectangle(62, 405, 260, 1, text, 0.32).setOrigin(0);
    if (issued) drawOperativePhoto(this, { ...OPERATIVE.photo.kiosk, cx: 84, cy: 453, w: 44, h: 55 });
    const x = issued ? 120 : 63;
    label(x, 434, issued ? 'Visitor pass   /   ' + OPERATIVE.badgeId : 'Visitor sign-in', 12);
    label(x, 463, OPERATIVE.badgeName + (issued ? '' : '    /    Badge pending'), 16, true);
    const help = label(63, 507, 'Controls   X / Tab', 12).setInteractive({ useHandCursor: true });
    this.controllerStatus = label(900, 507, '', 12).setOrigin(1, 0.5)
      .setBackgroundColor(PALETTE.base).setPadding(9, 5);
    this.controls = this.add.container(0, 0).setDepth(10).setVisible(false);
    const sheet = this.add.rectangle(480, 270, 960, 540, base, 0.94).setInteractive();
    onUiResize(this, extra => {
      sheet.setDisplaySize(960 + 2 * extra, 540);
    });
    this.controls.add(sheet);
    this.controls.add(label(206, 70, 'Controls', 38, true));
    const rows = [
      ['Move', 'Left stick', 'WASD'],
      ['Creep', 'Light push', 'Shift'],
      ['Run', 'Full push', 'C'],
      ['Interact', 'A', 'E'],
      ['Throw a coin', 'RT', 'Space / left click'],
      ['Pause', 'Start', 'Esc'],
    ];
    rows.forEach((row, i) => row.forEach((part, j) => {
      this.controls.add(label([206, 405, 620][j], 127 + 42 * i, part, j ? 15 : 20, !j));
    }));
    this.controls.add(label(206, 390, 'RT or Space throws ahead. Click to throw at the cursor.', 16));
    this.controls.add(label(206, 414, 'The ring marks the landing. The sound draws guards only.', 15));
    this.controls.add(label(206, 473, 'B / Esc / Click to return', 15).setColor(PALETTE.amber));
    sheet.on('pointerdown', () => this.controls.setVisible(false));
    help.on('pointerdown', () => this.controls.setVisible(true));
    this.input.keyboard?.on('keydown-TAB', (event: KeyboardEvent) => {
      event.preventDefault();
      if (!event.repeat) this.controls.setVisible(!this.controls.visible);
    });
    this.input.keyboard?.on('keydown-ESC', () => this.controls.setVisible(false));
    this.padHeld = false;
    fadeIn(this, 550);
  }

  update(_time: number, delta: number): void {
    const pad = readController(this);
    this.controllerStatus.setText(pad ? 'Controller connected' : 'Press A to connect a controller');
    const pressed = !!(pad?.X || pad?.B);
    if (pressed && !this.padHeld) this.controls.setVisible(!!pad?.X && !this.controls.visible);
    this.padHeld = pressed;
    if (!this.controls.visible) this.menu.update(pad);
    this.arrow.y = ROWS.top + this.menu.selectedIndex * ROWS.rowHeight;
    this.rain.clear();
    if (!motionAllowed() || this.controls.visible) return;
    this.elapsed += delta;
    const extra = sideSpace(this);
    for (let i = 0; i < 65 + extra / 10; i++) {
      const y = (i * 131 + this.elapsed * (0.27 + (i % 5) * 0.028)) % 568 - 18;
      const x = 390 + (i * 113) % (600 + extra) - y * 0.08;
      this.rain.lineStyle(0.65, PALETTE_HEX.text, 0.13).lineBetween(x, y, x - 1, y + 12);
    }
  }
}
