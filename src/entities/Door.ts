import { advanceDoor, easeDoor, holdForCrossing } from '../systems/doorMotion';
import { getSettings } from '../state/settings';
import Phaser from 'phaser';
import { nextOpeningMs, openTimeLeft } from '../systems/shift';
import { DOORS } from '../config/doors';
import type { InsideRelease } from '../systems/insideRelease';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import { READABILITY } from '../config/readability';
import type { DoorKind, DoorRect } from '../world/BuildingMap';

/** Barrier fill colour per door type, all distinct from the brick walls. */
const CLOSED_COLOUR: Record<DoorKind, number> = {
  badge: 0x9098a0, // grey security gate
  smokers: 0x8a6d43, // wooden fire-exit door
  shutter: 0x6b7077, // metal roller shutter
};


/**
 * One door filling a gap in the building's outer wall. Closed, it is a solid
 * barrier you collide with; open, the barrier and its collision switch off so
 * anyone can pass. Badge doors accept staff badges and a configured inside
 * release. The smokers' and shutter doors open on their own
 * repeating schedules.
 *
 * Each door has a backlit status sign. The door's name fades in above the
 * lamp as the player gets further away, so a trek across the car park is a
 * decision, not a gamble.
 */
export class Door {
  readonly rect: DoorRect;

  private isOpenNow = false;
  private readonly panel: Phaser.GameObjects.Graphics;
  private travel = 0;
  private crossingDeadline?: number;
  private tailgateCloseAt = 0; // badge doors only
  private readonly barrier: Phaser.GameObjects.Rectangle;
  private readonly lamp: Phaser.GameObjects.Text;
  private readonly label: Phaser.GameObjects.Text;

  private readonly switchLight?: Phaser.GameObjects.Rectangle;
  private readonly switchLabel?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, rect: DoorRect, readonly release?: InsideRelease) {
    this.rect = rect;
    this.panel = scene.add.graphics().setDepth(12);
    this.drawPanel();
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;

    this.barrier = scene.add
      .rectangle(cx, cy, rect.width, rect.height, CLOSED_COLOUR[rect.kind])
      .setDepth(11);
    scene.physics.add.existing(this.barrier, true);

    // The lamp and label render above the lighting veil (depth 25): a lit
    // fixture is visible in the dark, that is its whole job.
    this.lamp = scene.add
      .text(cx, rect.y - READABILITY.doorLamp.lampRisePx, '', {
        fontFamily: FONTS.mono,
        fontSize: '10px',
        backgroundColor: '#151e25',
        padding: { x: 5, y: 1 },
      })
      .setResolution(2)
      .setOrigin(0.5)
      .setDepth(26);
    this.label = scene.add
      .text(cx, rect.y - READABILITY.doorLamp.labelRisePx, rect.id.toUpperCase(), {
        fontFamily: FONTS.mono,
        fontSize: '11px',
        color: PALETTE.text,
      })
      .setOrigin(0.5)
      .setDepth(26)
      .setAlpha(0);
    if (release) {
      const { x, y } = release.panel;
      scene.add.rectangle(x, y, 14, 19, PALETTE_HEX.base).setStrokeStyle(1, PALETTE_HEX.text).setDepth(26);
      this.switchLight = scene.add.rectangle(x, y, 8, 11, PALETTE_HEX.sheet).setDepth(27);
      const facingLeft = rect.height > rect.width && x < cx;
      this.switchLabel = scene.add.text(x + (facingLeft ? -12 : 12), y, 'EXIT SWITCH', {
        fontFamily: FONTS.mono, fontSize: '11px', color: PALETTE.amber, backgroundColor: PALETTE.base,
        padding: { x: 5, y: 3 },
      }).setOrigin(facingLeft ? 1 : 0, 0.5).setDepth(27).setResolution(2).setVisible(false);
    }
    this.applyOpen(false);
  }

  get isOpen(): boolean {
    return this.isOpenNow;
  }

  get kind(): DoorKind {
    return this.rect.kind;
  }

  get id(): string {
    return this.rect.id;
  }

  /** The static barrier body, for colliders. */
  get body(): Phaser.Physics.Arcade.StaticBody {
    return this.barrier.body as Phaser.Physics.Arcade.StaticBody;
  }

  /** The barrier game object, for wiring colliders in the scene. */
  get gameObject(): Phaser.GameObjects.Rectangle {
    return this.barrier;
  }

  /** Centre of the door, for staff-proximity and tailgate checks. */
  get centreX(): number {
    return this.rect.x + this.rect.width / 2;
  }
  get centreY(): number {
    return this.rect.y + this.rect.height / 2;
  }

  /** Whether a point sits inside the door's opening (for tailgate checks). */
  contains(x: number, y: number): boolean {
    return (
      x >= this.rect.x &&
      x <= this.rect.x + this.rect.width &&
      y >= this.rect.y &&
      y <= this.rect.y + this.rect.height
    );
  }

  /**
   * An authorised staff member badged through: open for the tailgate window.
   * During lockdown badge doors deny everyone, staff included.
   */
  badge(now: number, lockdown = false): void {
    if (this.rect.kind !== 'badge' || lockdown) {
      return;
    }
    this.tailgateCloseAt = now + DOORS.tailgateWindowMs;
  }

  /**
   * Recomputes open/closed for this frame. In lockdown the readers deny badges
   * and the smokers' door stays sealed; only the loading-dock shutter keeps its
   * delivery schedule, so it is the one way out. The player's position drives
   * the label fade: the further away they are, the stronger the door's name.
   */
  update(now: number, lockdown = false, playerX?: number, playerY?: number, delta = 0, crossing = false): void {
    let shouldOpen: boolean;
    switch (this.rect.kind) {
      case 'smokers':
      case 'shutter':
        shouldOpen = openTimeLeft(this.rect.kind, now, lockdown) > 0;
        break;
      case 'badge':
      default:
        shouldOpen = !!this.release?.open || (!lockdown && now < this.tailgateCloseAt);
        if (this.release) {
          const { inside, open, inReach } = this.release;
          this.switchLight?.setFillStyle(open ? 0x94efbb : inside ? PALETTE_HEX.amber : PALETTE_HEX.sheet);
          this.switchLabel?.setVisible(inside && !open).setText(inReach ? 'EXIT   A OR E' : 'EXIT SWITCH');
        }
        break;
    }
    this.crossingDeadline = holdForCrossing(now, shouldOpen, crossing && this.isOpenNow, this.crossingDeadline);
    if (this.crossingDeadline !== undefined && now < this.crossingDeadline) shouldOpen = true;
    if (shouldOpen !== this.isOpenNow) {
      this.applyOpen(shouldOpen);
    }

    if (!shouldOpen) {
      const sealed = lockdown && this.kind !== 'shutter';
      const status = this.release?.inside ? 'EXIT SWITCH' : sealed ? 'LOCKDOWN' : this.kind === 'badge' ? 'BADGE ONLY'
        : `OPENS IN ${Math.ceil(nextOpeningMs(this.kind, now) / 1000)}s`;
      this.lamp.setText(status);
    }

    const next = advanceDoor(this.kind, this.travel, shouldOpen, delta, getSettings().screenEffects);
    if (next !== this.travel) {
      this.travel = next;
      this.drawPanel();
    }

    if (playerX !== undefined && playerY !== undefined) {
      const { labelFadeStartPx, labelFadeFullPx, labelMaxAlpha } = READABILITY.doorLamp;
      const dist = Phaser.Math.Distance.Between(playerX, playerY, this.centreX, this.centreY);
      const t = Phaser.Math.Clamp(
        (dist - labelFadeStartPx) / (labelFadeFullPx - labelFadeStartPx),
        0,
        1
      );
      this.label.setAlpha(t * labelMaxAlpha);
    }
  }

  /** Draw in local coordinates so the same hardware fits a vertical gate. */
  private drawPanel(): void {
    const g = this.panel.clear().setPosition(this.centreX, this.centreY);
    const vertical = this.rect.height > this.rect.width;
    g.setRotation(vertical ? Math.PI / 2 : 0);
    const half = Math.max(this.rect.width, this.rect.height) / 2;
    const depth = Math.min(this.rect.width, this.rect.height);
    const t = easeDoor(this.travel);
    g.fillStyle(0x0e1116, 0.45).fillRect(-half, -depth / 2, 5, depth).fillRect(half - 5, -depth / 2, 5, depth);
    if (this.kind === 'shutter') {
      const top = -depth / 2;
      const h = (1 - t) * (depth - 4) + 4;
      g.fillStyle(0x464e55).fillRect(-half, top, half * 2, h);
      for (let y = top; y < top + h - 4; y += 5) {
        g.fillStyle(0x889199).fillRect(-half, y, half * 2, 2);
      }
      g.fillStyle(0x232931).fillRect(-half, top + h - 3, half * 2, 3);
      return;
    }
    for (const side of [-1, 1]) {
      const x = half * side;
      const reach = this.kind === 'badge' ? half * (1 - t) : half * Math.cos(t * Math.PI / 2);
      const y = this.kind === 'badge' ? 0 : -half * Math.sin(t * Math.PI / 2);
      const tip = x - side * reach;
      g.lineStyle(12, 0x101924, 0.48).lineBetween(x, 3, tip, y + 3);
      g.lineStyle(8, CLOSED_COLOUR[this.kind]).lineBetween(x, 0, tip, y);
      g.lineStyle(1.5, 0xc7cdd4, 0.8).lineBetween(x, -3, tip, y - 3);
      g.fillStyle(0x27333d).fillCircle(x, 0, 5);
      g.fillStyle(0xc7cdd4).fillCircle(tip + side * reach * 0.13, y * 0.87, 2.4);
    }
  }

  private applyOpen(open: boolean): void {
    this.isOpenNow = open;
    this.barrier.setVisible(false);
    this.body.enable = !open;

    this.lamp.setText(open ? 'OPEN' : 'CLOSED').setColor(open ? '#94efbb' : PALETTE.text);
  }
}
