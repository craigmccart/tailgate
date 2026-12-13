import type Phaser from 'phaser';
import { THROW } from '../config/throw';
import { PALETTE_HEX } from '../config/palette';
import { aimArcPoint, type Point } from '../systems/aimArc';
import { coinLanding } from '../systems/coin';
import type { Rect } from '../systems/occlusion';

/** The projected shadow follows the floor. Only the first contact makes a noise. */
export class Coin {
  private readonly disc: Phaser.GameObjects.Ellipse;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private floor: Point;
  private age = 0;
  private bounce = -1;
  private readonly duration: number;

  constructor(scene: Phaser.Scene, private readonly start: Point, private readonly end: Point,
    private readonly land: (x: number, y: number) => void) {
    this.floor = start;
    this.duration = Math.max(100, 1000 * Math.hypot(end.x - start.x, end.y - start.y) / THROW.boltSpeedPxPerSec);
    this.shadow = scene.add.ellipse(start.x, start.y, 8, 4, PALETTE_HEX.base, 0.72).setDepth(37);
    this.disc = scene.add.ellipse(start.x, start.y, 7, 5, PALETTE_HEX.text)
      .setStrokeStyle(1, 0xffffff).setDepth(42);
  }

  update(dt: number, solids: readonly Rect[]): boolean {
    if (this.bounce >= 0) {
      this.bounce += dt;
      const t = Math.min(1, this.bounce / 380);
      this.disc.setY(this.floor.y - 8 * Math.abs(Math.sin(2 * Math.PI * t)) * (1 - t));
      if (t < 1) return false;
      this.shadow.destroy();
      this.disc.destroy();
      return true;
    }
    this.age += dt;
    const t = Math.min(1, this.age / this.duration);
    const next = { x: this.start.x + (this.end.x - this.start.x) * t,
      y: this.start.y + (this.end.y - this.start.y) * t };
    this.floor = coinLanding(this.floor, next, solids);
    this.shadow.setPosition(this.floor.x, this.floor.y);
    if (t === 1 || this.floor.x !== next.x || this.floor.y !== next.y) {
      this.bounce = 0;
      this.disc.setPosition(this.floor.x, this.floor.y).setScale(1);
      this.land(this.floor.x, this.floor.y);
    } else {
      const air = aimArcPoint(this.start, this.end, t, THROW.flight);
      this.disc.setPosition(air.x, air.y).setScale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * 14)));
    }
    return false;
  }
}
