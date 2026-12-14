import Phaser from 'phaser';
import { AudioManager } from '../audio/AudioManager';
import { OPERATIVE } from '../config/kiosk';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { readController } from '../input/controller';
import { getLevels } from '../state/levels';
import { acknowledgeCampaign, getLevelProgress } from '../state/progress';
import { arrivalBackdrop, fitUiCamera } from '../ui/uiCamera';
import { fadeIn } from '../ui/transitions';
import { motionAllowed } from './SiteViewScene';

/** A signed-off visitor pass. Older completed saves receive it at the kiosk. */
export class CampaignScene extends Phaser.Scene {
  private enter?: Phaser.Input.Keyboard.Key;
  private armed = false;
  private next: 'menu' | 'report' = 'menu';

  constructor() { super('campaign'); }

  create(data: { next: 'menu' | 'report' }): void {
    this.next = data.next;
    this.armed = false;
    this.enter = this.input.keyboard?.addKey('ENTER');
    fitUiCamera(this);
    arrivalBackdrop(this);
    const { base, amber, sheet } = PALETTE_HEX;
    this.add.rectangle(480, 270, 3000, 540, base, 0.76);
    this.add.rectangle(480, 270, 814, 444, sheet).setStrokeStyle(1, amber, 0.65);
    this.add.rectangle(480, 52, 814, 8, amber);
    const text = (x: number, y: number, line: string, size = 15, display = false) =>
      this.add.text(x, y, line, {
        fontFamily: display ? FONTS.display : FONTS.mono, fontSize: size + 'px', color: PALETTE.text,
      }).setOrigin(0, 0.5);
    text(110, 93, 'TAILGATE    /    CAMPAIGN COMPLETE').setColor(PALETTE.amber);
    text(108, 147, 'All three sites signed off', 53, true).setColor('#f5f7fa');
    text(110, 198, 'Well done, Reyes. You can hand your visitor pass back now.', 16, true);
    const seal = this.add.container(774, 142, [
      this.add.circle(0, 0, 61).setStrokeStyle(3, amber),
      this.add.circle(0, 0, 55).setStrokeStyle(1, amber),
      text(0, -10, '3 / 3', 39, true).setOrigin(0.5).setColor(PALETTE.amber),
      text(0, 23, 'CLOSED', 14).setOrigin(0.5).setColor(PALETTE.amber),
    ]).setAngle(-10);
    if (motionAllowed()) {
      seal.setAlpha(0);
      this.tweens.add({ targets: seal, scale: { from: 1.28, to: 1 }, alpha: 1, delay: 335, duration: 125 });
    }
    text(110, 248, 'ENGAGEMENT', 13);
    text(510, 248, 'BEST RATING', 13);
    text(745, 248, 'BEST TIME', 13);
    const rows = getLevels().filter(level => level.playable);
    rows.forEach((job, i) => {
      const y = 286 + 45 * i;
      const best = getLevelProgress(job.id);
      const seconds = best.bestTimeSec;
      const clock = seconds === null ? '--:--' : [Math.floor(seconds / 60), seconds % 60]
        .map(n => String(n).padStart(2, '0')).join(':');
      this.add.rectangle(480, y - 22, 740, 1, 0x35414b);
      const tick = this.add.graphics().lineStyle(3, amber);
      tick.lineBetween(111, y, 116, y + 5).lineBetween(116, y + 5, 126, y - 6);
      if (motionAllowed()) this.tweens.add({ targets: tick, alpha: { from: 0, to: 1 }, delay: 180 + i * 130, duration: 140 });
      text(143, y, job.name, 21, true);
      text(510, y, best.bestRating ?? 'COMPLETE').setColor(PALETTE.amber);
      text(745, y, clock);
    });
    text(110, 446, OPERATIVE.badgeId + '    /    VISIT COMPLETE', 14);
    this.add.rectangle(695, 445, 308, 47, amber).setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.continue());
    text(695, 445, this.next === 'report' ? 'A / ENTER    View final report' : 'A / ENTER    Return to menu', 20, true)
      .setOrigin(0.5).setColor(PALETTE.base);
    this.time.delayedCall(460, () => new AudioManager().playFoley('document-stamp', 0.62));
    fadeIn(this);
  }

  update(): void {
    if (!this.enter?.isDown && !readController(this)?.A) this.armed = true;
    else if (this.armed) this.continue();
  }

  private continue(): void {
    if (!this.armed) return;
    this.armed = false;
    acknowledgeCampaign();
    this.scene.start(this.next, { alreadyRecorded: true });
  }
}
