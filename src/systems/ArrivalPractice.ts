import Phaser from 'phaser';
import { OBJECTIVES } from '../config/objectives';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import type { LevelDef } from '../state/levels';
import { hasSeenHint, markHintSeen } from '../state/progress';
import type { ObjectivePoint } from '../world/BuildingMap';

const HINT = 'visitor-sign';

/** A short, optional camera check. The sign never enters the site's evidence list. */
export class ArrivalPractice {
  readonly target: ObjectivePoint;
  private readonly marker: Phaser.GameObjects.Rectangle;
  private readonly skipKey?: Phaser.Input.Keyboard.Key;
  private skipHeld = true;
  private readonly listener?: Phaser.GameObjects.Text;
  private readonly dot?: Phaser.GameObjects.Arc;
  active: boolean;
  step: 'move' | 'photo' | 'coin' = 'move';

  constructor(scene: Phaser.Scene, private readonly levelId: string,
    private readonly sign: NonNullable<LevelDef['practiceSign']>, checkpoint: boolean) {
    const { x, y } = sign;
    this.target = { id: HINT, kind: 'practice', x, y };
    this.active = !checkpoint && !hasSeenHint(levelId, HINT);
    scene.add.text(x, y, 'P  VISITORS', {
      fontFamily: FONTS.mono, fontSize: '11px', color: PALETTE.text,
      backgroundColor: '#264661', padding: { x: 6, y: 4 },
    }).setResolution(2).setOrigin(0.5).setDepth(26);
    this.marker = scene.add.rectangle(x, y, 92, 30).setStrokeStyle(2, PALETTE_HEX.amber)
      .setDepth(27).setVisible(this.active);
    if (this.active) {
      this.skipKey = scene.input.keyboard?.addKey('Q');
      const at = sign.listener;
      this.dot = scene.add.circle(at.x, at.y, 5, PALETTE_HEX.text).setDepth(30);
      this.listener = scene.add.text(at.x - 12, at.y, '', {
        fontFamily: FONTS.mono, fontSize: '12px', color: PALETTE.text, backgroundColor: PALETTE.base,
        padding: { x: 7, y: 5 }, align: 'right', lineSpacing: 3,
      }).setResolution(2).setOrigin(1, 0.5).setDepth(31);
    }
  }

  update(x: number, y: number, padX: boolean, radius: number): ObjectivePoint | undefined {
    if (!this.active) return;
    const distance = Math.hypot(x - this.sign.x, y - this.sign.y);
    const skip = padX || !!this.skipKey?.isDown;
    if ((skip && !this.skipHeld) || distance > this.sign.leaveRadiusPx) {
      this.finish();
      return;
    }
    this.skipHeld = skip;
    if (this.step === 'coin') return;
    const at = this.sign.listener;
    const heard = radius > 0 && Math.hypot(x - at.x, y - at.y) <= radius;
    this.step = distance <= OBJECTIVES.interactRangePx ? 'photo' : 'move';
    this.listener?.setText(heard ? 'GUARD HERE\nWOULD HEAR YOU' : 'GUARD HERE\nCANNOT HEAR YOU')
      .setColor(heard ? PALETTE.amber : PALETTE.text);
    this.dot?.setFillStyle(heard ? PALETTE_HEX.amber : PALETTE_HEX.text);
    return this.step === 'photo' ? this.target : undefined;
  }

  get prompt(): string {
    return this.step === 'coin'
      ? 'RIGHT TRIGGER OR SPACE TO THROW AHEAD. LEFT CLICK TO AIM AND THROW.'
      : 'MOVE TO THE SIGN. GUARDS INSIDE YOUR NOISE RING HEAR YOU.';
  }

  photoTaken(): void {
    this.step = 'coin';
    this.marker.setVisible(false);
    this.listener?.setVisible(false);
    this.dot?.setVisible(false);
  }

  finish(): void {
    if (this.step === 'coin') markHintSeen(this.levelId, 'coin');
    this.active = false;
    this.marker.setVisible(false);
    this.listener?.setVisible(false);
    this.dot?.setVisible(false);
    markHintSeen(this.levelId, HINT);
  }
}
