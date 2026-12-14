import { readController } from '../input/controller';
import Phaser from 'phaser';
import { ART } from '../config/art';
import { HIJACK } from '../config/hijack';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { getSettings } from '../state/settings';
import type { FeedInfo } from '../systems/CameraSystem';
import { grainStep } from '../systems/grainStep';
import { MenuController } from '../ui/MenuController';
import { fitUiCamera, onUiResize } from '../ui/uiCamera';
import { UI_HEIGHT, UI_WIDTH } from '../ui/viewport';
import type { BuildingScene } from './BuildingScene';

/** The feed viewport, shared with BuildingScene's secondary camera. */
const FEED = HIJACK.feed;

/** Texture key for the generated CCTV grain, built once at first use. */
const NOISE_KEY = 'cctvNoise';
const NOISE_SIZE = 64;

/**
 * The CCTV multiplexer, launched over a still-running BuildingScene when the
 * player uses the security office console. This scene draws only the chrome:
 * the live picture inside the bezel is the building scene itself, rendered
 * through a second camera scrolled to whichever CCTV is selected. Cycle feeds
 * with left and right, loop the selected feed to freeze its detection, and
 * exit with B or Escape. Fully pad-navigable like every meta screen.
 */
export class HijackScene extends Phaser.Scene {
  private building!: BuildingScene;
  private menu!: MenuController;
  private feeds: FeedInfo[] = [];
  private feedIndex = 0;
  private cameraName!: Phaser.GameObjects.Text;
  private cameraNumber!: Phaser.GameObjects.Text;
  private feedLabel!: Phaser.GameObjects.Text;
  private feedStatus!: Phaser.GameObjects.Text;
  private chargesText!: Phaser.GameObjects.Text;
  private statusLine!: Phaser.GameObjects.Text;
  private grain!: Phaser.GameObjects.TileSprite;
  private scanlines!: Phaser.GameObjects.Graphics;
  /** Scene-clock ts of the next grain pattern jump. */
  private nextGrainStepAt = 0;

  constructor() {
    super('hijack');
  }

  create(): void {
    fitUiCamera(this);
    this.building = this.scene.get('building') as BuildingScene;
    this.feeds = this.building.hijackFeeds().feeds;
    this.feedIndex = 0;

    this.drawChrome();
    this.drawCctvTreatment();

    this.feedLabel = this.add.text(FEED.x, FEED.y + FEED.height + 10, '', {
      fontFamily: FONTS.mono,
      fontSize: '12px',
      color: PALETTE.amber,
    });
    this.feedStatus = this.add
      .text(FEED.x + FEED.width, FEED.y + FEED.height + 10, '', {
        fontFamily: FONTS.mono,
        fontSize: '12px',
        color: PALETTE.text,
      })
      .setOrigin(1, 0);
    this.chargesText = this.add
      .text(790, 272, '', { fontFamily: FONTS.mono, fontSize: '12px', color: PALETTE.text })
      .setOrigin(0.5);
    this.statusLine = this.add
      .text(480, 58, '', { fontFamily: FONTS.mono, fontSize: '11px', color: PALETTE.text })
      .setOrigin(0.5);

    const selected = () => this.feeds[this.feedIndex]?.number ?? 'NO SIGNAL';
    this.menu = new MenuController(
      this,
      [{
        kind: 'action',
        get label() { return 'Loop ' + selected(); },
        adjust: dir => this.cycleFeed(dir),
        onSelect: () => this.loopFeed(),
      }],
      { x: 793, top: 401, rowHeight: 56, width: 232, labelSize: 23, buttons: true },
      { onBack: () => this.building.hijackClose() }
    );

    if (this.feeds.length > 0) {
      this.building.hijackShowFeed(this.feeds[this.feedIndex].id);
    }

    // A blinking REC pip in the bezel corner: the feed is being watched.
    const rec = this.add.circle(FEED.x + FEED.width - 14, FEED.y + 14, 4, PALETTE_HEX.amber);
    if (getSettings().screenEffects) this.tweens.add({ targets: rec, alpha: 0.15, duration: 1100, yoyo: true, repeat: -1 });
  }

  update(time: number): void {
    const pad = readController(this);
    this.menu.update(pad);

    // Grain and scanlines are atmosphere, so they follow SCREEN EFFECTS: off
    // means off. By default the grain is fixed (step 0) and never re-rolls;
    // a configured step makes it jump that often, never every frame.
    const effectsOn = getSettings().screenEffects;
    this.grain.setVisible(effectsOn);
    this.scanlines.setVisible(effectsOn);
    const step = grainStep(time, this.nextGrainStepAt, ART.cctv.grainStepMs);
    this.nextGrainStepAt = step.nextAtMs;
    if (step.reroll) {
      this.grain.setTilePosition(Math.random() * NOISE_SIZE, Math.random() * NOISE_SIZE);
    }

    // Live readouts: loop and re-sync timers tick down while the world runs.
    const info = this.building.hijackFeeds();
    this.feeds = info.feeds;
    const feed = this.feeds[this.feedIndex];
    this.cameraName.setText(feed ? feed.id.replace(/-/g, ' ').toUpperCase() : 'NO SIGNAL');
    this.cameraNumber.setText(feed?.number ?? 'OFFLINE');
    this.feedLabel.setText(feed ? 'SELECTED   /   ' + feed.number + '   /   ' + (this.feedIndex + 1) + ' OF ' + this.feeds.length : 'NO SIGNAL');
    this.feedStatus.setText(feed ? feedStatusText(feed) : '');
    const colour = feed && feed.frozenRemainingMs > 0 ? PALETTE.amber : PALETTE.text;
    if (this.feedStatus.style.color !== colour) this.feedStatus.setColor(colour);
    this.chargesText.setText(`Charges remaining ${info.chargesRemaining}`);
  }

  private cycleFeed(dir: -1 | 1): void {
    if (this.feeds.length === 0) {
      return;
    }
    this.feedIndex = (this.feedIndex + dir + this.feeds.length) % this.feeds.length;
    this.building.hijackShowFeed(this.feeds[this.feedIndex].id);
    this.statusLine.setText('');
  }

  private loopFeed(): void {
    const feed = this.feeds[this.feedIndex];
    if (!feed) {
      return;
    }
    const result = this.building.hijackFreeze(feed.id);
    const line =
      result === 'frozen'
        ? feed.number + ' looped. Close the console to move.'
        : result === 'no-charges'
          ? 'NO LOOP CHARGES REMAINING'
          : result === 'offline'
            ? 'CAMERA OFFLINE: NOTHING TO LOOP'
            : 'FEED RE-SYNCING: TRY AGAIN LATER';
    this.statusLine.setText(line);
  }

  /** The dark terminal chrome with a hole where the live feed shows through. */
  private drawChrome(): void {
    const { base, text, amber } = PALETTE_HEX;
    const mid = FEED.y + FEED.height / 2;
    const bottom = FEED.y + FEED.height;
    const right = FEED.x + FEED.width;
    // A clear aperture for the live camera, also on ultrawide screens.
    const shade = this.add.graphics();
    onUiResize(this, extra => {
      const width = UI_WIDTH + extra * 2;
      shade.clear().fillStyle(base, 0.96)
        .fillRect(-extra, 0, width, FEED.y)
        .fillRect(-extra, bottom, width, UI_HEIGHT - bottom)
        .fillRect(-extra, FEED.y, FEED.x + extra, FEED.height)
        .fillRect(right, FEED.y, UI_WIDTH + extra - right, FEED.height);
    });
    this.add.rectangle(FEED.x + FEED.width / 2, mid, FEED.width, FEED.height)
      .setStrokeStyle(1, amber);
    const label = (x: number, y: number, copy: string, size: number, display = false) =>
      this.add.text(x, y, copy, { fontFamily: display ? FONTS.display : FONTS.mono,
        fontSize: size + 'px', color: PALETTE.text, lineSpacing: 6 }).setOrigin(0, 0.5);
    label(38, 53, 'Security cameras', 39, true);
    label(923, 55, 'B / Esc    Close console', 14).setOrigin(1, 0.5);
    this.cameraName = label(677, 133, '', 26, true).setColor(PALETTE.amber);
    const seconds = Math.round(HIJACK.freezeDurationMs / 1000);
    label(678, 207, 'Only the highlighted camera\nignores you for ' + seconds + ' seconds.\nGuards and other live\ncameras can still spot you.', 14);
    this.add.rectangle(792, 298, 235, 1, text, 0.35);
    this.cameraNumber = label(793, 335, '', 20).setOrigin(0.5);
    for (const dir of [-1, 1] as const) {
      const x = 793 + dir * 94;
      label(x, 335, dir < 0 ? '<' : '>', 22).setOrigin(0.5).setColor(PALETTE.amber);
      this.add.zone(x, 335, 48, 48).setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.menu.adjust(dir));
    }
    label(38, 503, 'Left / Right   Select camera', 13);
    label(923, 503, 'A / Enter   Loop selected camera', 13).setOrigin(1, 0.5);
    this.add.rectangle(480, 476, 884, 1, text, 0.25);
  }

  /**
   * The closed-circuit look over the live picture: grain, scanlines, an amber
   * monitor cast, darkened edges and a slow CRT roll bar. All generated, all
   * inside the bezel, and every motion in it is small and slow on purpose.
   */
  private drawCctvTreatment(): void {
    const cctv = ART.cctv;
    const cx = FEED.x + FEED.width / 2;
    const cy = FEED.y + FEED.height / 2;

    // The amber monitor cast: the feed reads as a tube, not a window.
    this.add.rectangle(cx, cy, FEED.width, FEED.height, PALETTE_HEX.amber, cctv.amberCastAlpha);

    // Static grain from the generated noise texture.
    HijackScene.ensureNoise(this);
    this.grain = this.add
      .tileSprite(cx, cy, FEED.width, FEED.height, NOISE_KEY)
      .setAlpha(cctv.grainAlpha);

    // Scanlines: one thin dark line every few pixels.
    const lines = this.add.graphics();
    lines.fillStyle(PALETTE_HEX.base, cctv.scanlineAlpha);
    for (let y = FEED.y; y < FEED.y + FEED.height; y += cctv.scanlineGapPx) {
      lines.fillRect(FEED.x, y, FEED.width, 1);
    }
    this.scanlines = lines;
    const effectsOn = getSettings().screenEffects;
    this.grain.setVisible(effectsOn);
    this.scanlines.setVisible(effectsOn);

    // Darkened edges, like a worn tube.
    const v = cctv.vignetteAlpha;
    const edge = cctv.vignettePx;
    this.add.rectangle(cx, FEED.y + edge / 2, FEED.width, edge, PALETTE_HEX.base, v);
    this.add.rectangle(cx, FEED.y + FEED.height - edge / 2, FEED.width, edge, PALETTE_HEX.base, v);
    this.add.rectangle(FEED.x + edge / 2, cy, edge, FEED.height, PALETTE_HEX.base, v);
    this.add.rectangle(FEED.x + FEED.width - edge / 2, cy, edge, FEED.height, PALETTE_HEX.base, v);

    if (!effectsOn) return;
    // The roll bar: one soft band crawling down the tube on a loop.
    const bar = this.add.rectangle(
      cx,
      FEED.y + cctv.rollBarPx / 2,
      FEED.width,
      cctv.rollBarPx,
      PALETTE_HEX.text,
      cctv.rollBarAlpha
    );
    this.tweens.add({
      targets: bar,
      y: FEED.y + FEED.height - cctv.rollBarPx / 2,
      duration: cctv.rollDurationMs,
      repeat: -1,
    });
  }

  /** Builds the grain texture once: random grey static, tiled over the feed. */
  private static ensureNoise(scene: Phaser.Scene): void {
    if (scene.textures.exists(NOISE_KEY)) {
      return;
    }
    const tex = scene.textures.createCanvas(NOISE_KEY, NOISE_SIZE, NOISE_SIZE);
    if (!tex) {
      return;
    }
    const ctx = tex.getContext();
    const image = ctx.createImageData(NOISE_SIZE, NOISE_SIZE);
    for (let i = 0; i < image.data.length; i += 4) {
      const shade = Math.floor(Math.random() * 255);
      image.data[i] = shade;
      image.data[i + 1] = shade;
      image.data[i + 2] = shade;
      image.data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    tex.refresh();
  }
}

/** The status readout beside the feed label, matching the camera's truth. */
function feedStatusText(feed: FeedInfo): string {
  if (!feed.alive) {
    return 'OFFLINE';
  }
  if (feed.frozenRemainingMs > 0) {
    return `LOOPED ${Math.ceil(feed.frozenRemainingMs / 1000)}s`;
  }
  if (feed.cooldownRemainingMs > 0) {
    return `RE-SYNC ${Math.ceil(feed.cooldownRemainingMs / 1000)}s`;
  }
  return 'LIVE';
}
