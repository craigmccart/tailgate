import Phaser from 'phaser';
import { ART } from '../config/art';
import type { MovementIntent } from '../input/InputState';
import { CharacterAnimator } from '../systems/CharacterAnimator';
import type { CharacterSheets } from '../systems/characterSheets';
import { CHARACTER_BODIES } from '../config/characters';
import { createCharacterSprite, loadedSheetsFor } from './characterSprite';

/** What the player is wearing: plain clothes, or the warehouse hi-vis vest. */
export type PlayerOutfit = 'plain' | 'hivis';

/**
 * The player: a top-down Kenney sprite that rotates to face the way it is moving.
 * Phase 24: drawn from the rendered `player` sheets, or `player_hivis` while
 * the vest is worn (P24-3), falling back to the legacy sprite if they are not
 * loaded.
 * The walking sway, bob, idle breathing and drop shadow all come from the
 * shared CharacterAnimator. The sprite art faces east by default, which matches
 * Phaser's zero angle, so facing needs no offset. Collision uses a circle body,
 * which is unaffected by the sprite's rotation, so bumping walls stays stable
 * whichever way the player faces.
 */
export class Player {
  readonly sprite: Phaser.Physics.Arcade.Sprite;

  /** How far the player's noise currently carries, in pixels. 0 means silent. */
  noiseRadius = 0;

  private readonly animator: CharacterAnimator;
  private readonly outfits: Partial<Record<PlayerOutfit, CharacterSheets>>;
  private face = 0;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    // A circular collision body centred in the frame. The radius is a
    // world-pixel number from config (G1), never read from the art.
    const spec = CHARACTER_BODIES.player;
    const made = createCharacterSprite(scene, x, y, 'player', spec.bodyRadiusPx);
    this.sprite = made.sprite;
    this.sprite.setDepth(40);
    this.sprite.setCollideWorldBounds(true);

    // The vest sheets share the plain sheets' cell, so the swap never moves
    // the body. Without plain sheets the player is on legacy art and the
    // vest has no on-sprite cue: the HUD's HI-VIS line carries it.
    this.outfits = made.sheets
      ? { plain: made.sheets, hivis: loadedSheetsFor(scene, 'player_hivis') }
      : {};

    this.animator = new CharacterAnimator(scene, this.sprite, made.baseScale, spec.shadow, made.sheets);
  }

  /** Puts on or takes off the hi-vis vest by swapping sheets. No tint (P24-3). */
  setOutfit(outfit: PlayerOutfit): void {
    const sheets = this.outfits[outfit];
    if (sheets) this.animator.setSheets(sheets);
  }

  get body(): Phaser.Physics.Arcade.Body {
    return this.sprite.body as Phaser.Physics.Arcade.Body;
  }

  get x(): number {
    return this.sprite.x;
  }

  get y(): number {
    return this.sprite.y;
  }

  setVelocity(x: number, y: number): void {
    this.sprite.setVelocity(x, y);
  }

  /**
   * Faces the movement direction and hands the walk (sway, bob, breathing and
   * the drop shadow) to the shared animator. When idle the last facing holds.
   */
  applyMotion(intent: MovementIntent, deltaMs: number): void {
    const moving =
      intent.speed !== 'idle' && (intent.direction.x !== 0 || intent.direction.y !== 0);

    if (moving) {
      this.face = Math.atan2(intent.direction.y, intent.direction.x);
    }
    const stepRate = intent.speed === 'idle' ? 0 : ART.walk.stepRate[intent.speed];
    this.animator.update(deltaMs, moving, stepRate, this.face, intent.speed === 'run');
  }
}
