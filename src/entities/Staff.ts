import { openTimeLeft, shiftStop, type Shift } from '../systems/shift';
import Phaser from 'phaser';
import { CharacterAnimator } from '../systems/CharacterAnimator';
import { characterBodyFor, staffBodyRadiusPx } from '../systems/characterBody';
import { createCharacterSprite } from './characterSprite';

/** Staff walking pace, pixels per second. Unhurried, they are just working. */
const STAFF_SPEED = 85;

/** How close counts as reaching a route node. */
const ARRIVE_EPS = 6;

/** One stop on a staff route, from public/data/staff.json. */
export interface StaffNode {
  x: number;
  y: number;
  pauseMs: number;
}

/** A staff member definition from public/data/staff.json. */
export interface StaffDef {
  id: string;
  /** Game sprite name (staff_a / staff_b / staff_hivis): picks the rendered sheets or legacy texture. */
  sprite: string;
  /** Door ids this person can badge through. */
  badges: string[];
  route: StaffNode[];
  /** Two stops, inside and outside, with the outside pause reserved for returning. */
  shift?: Shift;
}

/**
 * A member of staff going about their day on a fixed route. Not a guard: no
 * vision cone, no suspicion, they simply walk their loop and badge through any
 * door they are authorised for. Their value to the player is cover: tailgating
 * one through a badge gate is a way in.
 */
export class Staff {
  readonly sprite: Phaser.Physics.Arcade.Sprite;
  readonly id: string;
  private readonly badges: string[];
  private readonly route: StaffNode[];
  private readonly shift?: Shift;
  private readonly item?: Phaser.GameObjects.Graphics;
  private routeIndex = 0;
  private resumeAt = 0;
  private facing = 0;
  private readonly animator: CharacterAnimator;

  constructor(scene: Phaser.Scene, def: StaffDef) {
    this.id = def.id;
    this.badges = def.badges;
    this.route = def.route;
    this.shift = def.shift;
    if (this.shift) {
      this.item = scene.add.graphics().setDepth(40).setVisible(false);
      if (this.shift === 'shutter') {
        this.item.fillStyle(0x69472f).fillRect(-8, -11, 17, 23)
          .fillStyle(0xb58b5d).fillRect(-8, -11, 15, 21)
          .fillStyle(0xd6b98a).fillRect(-2, -11, 3, 21)
          .fillStyle(0xeeeae3).fillRect(2, 1, 4, 7);
      } else {
        this.item.fillStyle(0x131d29).fillRoundedRect(-5, -3, 10, 6, 1)
          .fillStyle(0xb7dbed).fillRect(-4, -2, 7, 4);
      }
    }

    const start = def.route[0] ?? { x: 0, y: 0, pauseMs: 0 };
    const made = createCharacterSprite(scene, start.x, start.y, def.sprite, staffBodyRadiusPx(def));
    this.sprite = made.sprite;
    this.sprite.setDepth(39); // under the player and guard
    this.sprite.setCollideWorldBounds(true);
    // Staff are physical people, but the player must not shove their authored
    // patrol route out of alignment when they meet in a doorway or corridor.
    this.sprite.setPushable(false);

    this.animator = new CharacterAnimator(
      scene,
      this.sprite,
      made.baseScale,
      characterBodyFor(def.sprite).shadow,
      made.sheets
    );
  }

  get x(): number {
    return this.sprite.x;
  }
  get y(): number {
    return this.sprite.y;
  }

  isAuthorisedFor(doorId: string): boolean {
    return this.badges.includes(doorId);
  }

  update(now: number, dtMs: number, lockdown = false): void {
    if (this.shift) {
      const remaining = openTimeLeft(this.shift, now, lockdown);
      const [inside, outside] = this.route;
      this.routeIndex = shiftStop(remaining, outside.pauseMs, this.y > (inside.y + outside.y) / 2);
    }
    this.patrol(now);
    // Same shared walk and shadow as the player and guard, so nobody glides.
    const velocity = this.body.velocity.length();
    this.animator.update(
      dtMs,
      velocity > 1,
      CharacterAnimator.stepRateForSpeed(velocity),
      this.facing,
      false
    );
    if (this.item) {
      const carrying = this.shift === 'shutter' ? this.routeIndex === 0 && velocity > 1 : this.routeIndex === 1 && velocity < 1;
      const angle = this.sprite.rotation;
      this.item.setVisible(carrying).setRotation(angle)
        .setPosition(this.x + 16 * Math.cos(angle), this.y + 16 * Math.sin(angle));
    }
  }

  private patrol(now: number): void {
    if (this.route.length === 0 || now < this.resumeAt) {
      this.body.setVelocity(0, 0);
      return;
    }
    const node = this.route[this.routeIndex];
    const dx = node.x - this.x;
    const dy = node.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist <= ARRIVE_EPS) {
      this.body.setVelocity(0, 0);
      if (this.shift) return;
      this.resumeAt = now + node.pauseMs;
      this.routeIndex = (this.routeIndex + 1) % this.route.length;
      return;
    }
    this.facing = Math.atan2(dy, dx);
    this.body.setVelocity((dx / dist) * STAFF_SPEED, (dy / dist) * STAFF_SPEED);
  }

  private get body(): Phaser.Physics.Arcade.Body {
    return this.sprite.body as Phaser.Physics.Arcade.Body;
  }
}
