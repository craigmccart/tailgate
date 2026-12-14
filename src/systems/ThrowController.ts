import { type Controller } from '../input/controller';
import Phaser from 'phaser';
import { INPUT } from '../config/input';
import { PALETTE_HEX } from '../config/palette';
import { THROW } from '../config/throw';
import { Coin } from '../entities/Coin';
import { coinLanding } from './coin';
import type { Rect } from './occlusion';
import { recordBoltThrown } from '../state/runStats';
import { AimDisplayState } from './AimDisplayState';
import { pointerAimPoint, stickAimPoint, type AimPoint } from './aimPoint';

/**
 * Handles the distraction throw: aiming, the throw trigger, the live coins and
 * the aim reticle. Aim is by mouse (keyboard players) or the right stick
 * (gamepad); throw is Space, left-click or the right trigger. Kept out of the scene so
 * the scene just calls update() and reads how many coins are left.
 *
 * When a coin lands it calls the onNoise callback with the landing spot; the
 * scene turns that into a guard investigation.
 */
export class ThrowController {
  private boltsLeft: number;
  private readonly coins: Coin[] = [];
  private readonly reticle: Phaser.GameObjects.Graphics;
  private readonly aimDisplay = new AimDisplayState();
  private spaceQueued = false;
  private throwHeld = false;
  private readonly forward = new Phaser.Math.Vector2(1, 0);
  private pointerThrowQueued = false;
  /** When the window last regained focus, to swallow the refocus click. */
  private refocusedAt = 0;
  private readonly onNoise: (x: number, y: number, practice: boolean) => void;

  constructor(
    scene: Phaser.Scene,
    onNoise: (x: number, y: number, practice: boolean) => void,
    initialBolts: number = THROW.boltCount,
    private readonly onThrow: () => void = () => {},
    private readonly onImpact: (x: number, y: number) => void = () => {}
  ) {
    scene.input.keyboard?.addKey('SPACE').on('down', () => { this.spaceQueued = true; });
    this.onNoise = onNoise;
    this.boltsLeft = initialBolts;
    this.reticle = scene.add.graphics().setDepth(45);

    // Throws come from real pointerdown events on this scene, not from polling
    // the button state. Polling made every stray click a throw: the click that
    // refocuses the window after alt-tab, or a press carried over from another
    // screen, each quietly cost a coin and a report finding.
    scene.input.on('pointerdown', this.onPointerDown, this);

    const onRefocus = (): void => {
      this.refocusedAt = performance.now();
    };
    scene.game.events.on(Phaser.Core.Events.FOCUS, onRefocus);
    scene.game.events.on(Phaser.Core.Events.VISIBLE, onRefocus);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.game.events.off(Phaser.Core.Events.FOCUS, onRefocus);
      scene.game.events.off(Phaser.Core.Events.VISIBLE, onRefocus);
    });
  }

  /**
   * Drops any queued click. The scene calls this on frames where a throw must
   * not fire (the CCTV console is open, so clicks belong to the multiplexer),
   * otherwise a click made there would launch a coin the moment it closes.
   */
  discardQueued(pad?: Controller): void {
    this.spaceQueued = false;
    this.throwHeld = (pad?.R2 ?? 0) > 0.5;
    this.pointerThrowQueued = false;
  }

  /** Queues a throw for the next update, unless the click is window admin. */
  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0) {
      return;
    }
    // The click that gives the window focus back is not a throw. Depending on
    // the platform the focus lands just before or just after the pointer event,
    // so check both sides: the document still unfocused, or focus so fresh it
    // must have come from this same click.
    if (typeof document !== 'undefined' && !document.hasFocus()) {
      return;
    }
    if (performance.now() - this.refocusedAt < INPUT.swallowWindowMs) {
      return;
    }
    this.pointerThrowQueued = true;
  }

  get remaining(): number {
    return this.boltsLeft;
  }

  update(
    scene: Phaser.Scene,
    dtMs: number,
    playerX: number,
    playerY: number,
    pad: Controller | undefined,
    direction: Phaser.Math.Vector2,
    solids: readonly Rect[],
    practice = false
  ): boolean {
    if (direction.lengthSq()) this.forward.copy(direction);
    const aiming = pad && pad.rightStick.length() >= THROW.aimDeadzone;
    const held = (pad?.R2 ?? 0) > 0.5;
    const quickThrow = this.spaceQueued || (held && !this.throwHeld);
    this.spaceQueued = false;
    this.throwHeld = held;
    // A quick toss follows the last movement, never a parked mouse cursor.
    const controllerEngaged = !!aiming || quickThrow;
    const aim = quickThrow && !aiming
      ? stickAimPoint(playerX, playerY, this.forward.x, this.forward.y, THROW.maxRangePx)
      : this.computeAim(scene, playerX, playerY, pad);
    const pointer = scene.input.activePointer;
    const display = this.aimDisplay.update({
      dtMs,
      controllerEngaged,
      mouseX: pointer.x,
      mouseY: pointer.y,
      aimX: aim.x,
      aimY: aim.y,
      aimClamped: aim.clamped,
    });
    const origin = { x: playerX, y: playerY };
    const landing = coinLanding(origin, display.alpha > 0
      ? { x: display.aimX, y: display.aimY } : aim, solids);
    this.reticle.clear();
    if (this.boltsLeft > 0 && display.alpha > 0) {
      this.reticle.lineStyle(3, PALETTE_HEX.base, 0.85 * display.alpha);
      this.reticle.strokeEllipse(landing.x, landing.y, 16, 10);
      this.reticle.lineStyle(1.5, PALETTE_HEX.text, display.alpha);
      this.reticle.strokeEllipse(landing.x, landing.y, 16, 10);
    }

    const throwRequested = this.pointerThrowQueued || quickThrow;
    this.pointerThrowQueued = false;

    const thrown = throwRequested && this.boltsLeft > 0;
    if (thrown) {
      this.onThrow();
      this.coins.push(new Coin(scene, origin, landing, (x, y) => {
        this.onImpact(x, y);
        this.onNoise(x, y, practice);
      }));
      if (!practice) {
        this.boltsLeft -= 1;
        recordBoltThrown();
      }
    }

    for (let i = this.coins.length - 1; i >= 0; i--) {
      if (this.coins[i].update(dtMs, solids)) {
        this.coins.splice(i, 1);
      }
    }
    return thrown;
  }

  /**
   * The aim point, clamped to throw range, and whether it was clamped. Right
   * stick wins over the mouse; stick aim always sits at full range and is
   * never marked clamped (see systems/aimPoint.ts).
   */
  private computeAim(
    scene: Phaser.Scene,
    px: number,
    py: number,
    pad: Controller | undefined
  ): AimPoint {
    if (pad && pad.rightStick.length() >= THROW.aimDeadzone) {
      return stickAimPoint(px, py, pad.rightStick.x, pad.rightStick.y, THROW.maxRangePx);
    }

    const pointer = scene.input.activePointer;
    // Phaser only refreshes worldX and worldY when the mouse moves. The camera
    // keeps easing after that (travel and pointer look-ahead), so work the
    // world point out afresh through the camera, or the aim would trail the cursor.
    pointer.updateWorldPoint(scene.cameras.main);
    return pointerAimPoint(px, py, pointer.worldX, pointer.worldY, THROW.maxRangePx);
  }

}
