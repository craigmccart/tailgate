import { getSettings } from '../state/settings';
import Phaser from 'phaser';
import { ART } from '../config/art';
import { PALETTE_HEX } from '../config/palette';
import { CHARACTER_GAIT, CHARACTER_SHADOW } from '../config/characters';
import type { CharacterBodySpec } from './characterBody';
import { sheetForGait, type CharacterSheets } from './characterSheets';
import { initialWalkState, stepWalk, walkFrameIndex, type WalkState } from './walkCycle';

/**
 * The shared character animation: a walking sway and bob (extracted from the
 * player's Phase 5 feel), an idle breathing swell, and a code-drawn drop
 * shadow that grounds the sprite on the floor. Attach one to every moving
 * actor so nobody glides: the player passes its pace-based step rate, guards
 * and staff derive theirs from velocity via stepRateForSpeed().
 *
 * Phase 24: a character on rendered sheets also gets real legs. Each update
 * measures how far the sprite actually travelled, feeds it to the pure walk
 * cycle (P24-5) and shows the idle, walk or run sheet frame it picks. Every
 * sheet shares one cell size (P24-2), so swapping sheets never moves the body.
 * A character on legacy art has no sheets and keeps the sway and bob only.
 *
 * The circle physics body ignores rotation and the bob's scale change is
 * negligible for collision, so all of this stays presentation-only.
 */
export class CharacterAnimator {
  private readonly sprite: Phaser.Physics.Arcade.Sprite;
  private readonly baseScale: number;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly shadowOffsetYPx: number;
  private walkPhase = 0;
  private breathePhase = 0;
  private sheets: CharacterSheets | undefined;
  private walk: WalkState = initialWalkState();
  private lastX: number;
  private lastY: number;
  private shownKey = '';
  private shownFrame = -1;
  private heading?: number;

  /**
   * `shadow` is in world pixels from `src/config/characters.ts`, so the
   * shadow no longer depends on the sprite's frame size. On rendered `sheets`
   * it is enlarged by CHARACTER_SHADOW.renderedScale to suit the bigger body.
   */
  constructor(
    scene: Phaser.Scene,
    sprite: Phaser.Physics.Arcade.Sprite,
    baseScale: number,
    shadow: CharacterBodySpec['shadow'],
    sheets?: CharacterSheets
  ) {
    this.sprite = sprite;
    this.baseScale = baseScale;
    this.sheets = sheets;
    this.lastX = sprite.x;
    this.lastY = sprite.y;
    const shadowScale = sheets ? CHARACTER_SHADOW.renderedScale : 1;
    this.shadowOffsetYPx = shadow.offsetYPx * shadowScale;

    this.shadow = scene.add
      .ellipse(
        sprite.x,
        sprite.y,
        shadow.widthPx * shadowScale,
        shadow.heightPx * shadowScale,
        PALETTE_HEX.base,
        ART.shadow.alpha
      )
      .setDepth(ART.shadow.depth);
  }

  /** Step rate for velocity-driven characters (guards, staff). */
  static stepRateForSpeed(speedPxPerSec: number): number {
    return Phaser.Math.Clamp(
      speedPxPerSec / ART.walk.pxPerStep,
      ART.walk.minStepRate,
      ART.walk.maxStepRate
    );
  }

  /**
   * Swaps to another set of sheets (the player's outfit). The cell size is the
   * same, so the body stays put; the leg loop carries on where it was.
   */
  setSheets(sheets: CharacterSheets): void {
    this.sheets = sheets;
    this.shownKey = '';
    this.showLegs();
  }

  /**
   * Advances one frame and applies rotation, scale, the leg frame and the
   * shadow. `facing` is the raw heading in radians; the sway wobbles around
   * it while moving. `wantsRun` picks the run sheet over the walk sheet: it
   * comes from the character's intent, never a speed threshold.
   */
  update(dtMs: number, moving: boolean, stepRate: number, facing: number, wantsRun: boolean): void {
    const dtSec = dtMs / 1000;

    if (this.sheets) {
      const travelled = Math.hypot(this.sprite.x - this.lastX, this.sprite.y - this.lastY);
      this.walk = stepWalk(this.walk, travelled, dtMs, wantsRun, CHARACTER_GAIT);
      this.showLegs();
    }
    this.lastX = this.sprite.x;
    this.lastY = this.sprite.y;
    let bob: number;

    if (moving) {
      this.walkPhase += dtSec * stepRate;
      const sway = Math.sin(this.walkPhase) * ART.walk.swayRad;
      this.sprite.setRotation(facing + sway);
      // Double-time bounce reads as footsteps, exactly the Phase 5 numbers.
      bob = 1 + Math.sin(this.walkPhase * 2) * ART.walk.bobAmount;
    } else {
      this.walkPhase = 0;
      this.breathePhase += dtSec * ART.walk.breatheHz * Math.PI * 2;
      this.sprite.setRotation(facing);
      // A still character breathes instead of freezing.
      bob = 1 + Math.sin(this.breathePhase) * ART.walk.breatheAmount;
    }

    // Ease only the art. Collision and the guard vision cone keep the true heading.
    const target = this.sprite.rotation;
    this.heading = this.heading === undefined || !getSettings().screenEffects
      ? target : this.heading + Phaser.Math.Angle.Wrap(target - this.heading) * (1 - Math.exp(-dtMs / 42));
    this.sprite.setRotation(this.heading);
    this.sprite.setScale(this.baseScale * bob);

    // The shadow stays on the floor: it counter-scales against the bob so the
    // sprite appears to lift off it slightly on each step.
    this.shadow.setPosition(this.sprite.x, this.sprite.y + this.shadowOffsetYPx);
    this.shadow.setScale(2 - bob);
  }

  /** Shows the sheet and frame the walk state picks, touching the texture only on a change. */
  private showLegs(): void {
    if (!this.sheets) return;
    const sheet = sheetForGait(this.sheets, this.walk.gait);
    const frame = walkFrameIndex(this.walk, sheet.frames, CHARACTER_GAIT);
    if (sheet.key === this.shownKey && frame === this.shownFrame) return;
    this.sprite.setTexture(sheet.key, frame);
    this.shownKey = sheet.key;
    this.shownFrame = frame;
  }

  destroy(): void {
    this.shadow.destroy();
  }
}
