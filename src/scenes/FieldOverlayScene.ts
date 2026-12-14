import Phaser from 'phaser';
import { JUICE } from '../config/juice';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import type { LevelHint } from '../state/levels';
import { getSettings } from '../state/settings';
import { FeedTreatment } from '../systems/FeedTreatment';
import { HintSystem } from '../systems/HintSystem';
import { AlertBanner } from '../ui/AlertBanner';
import { FieldHud } from '../ui/FieldHud';
import { ScreenEdgeMarkers } from '../ui/ScreenEdgeMarkers';
import { detainedWashPlan } from '../ui/detainedWash';
import { fadeIn } from '../ui/transitions';
import { fitUiCamera, onUiResize } from '../ui/uiCamera';
import { UI_HEIGHT, UI_WIDTH } from '../ui/viewport';
import type { BuildingScene } from './BuildingScene';

/** What the building hands the overlay when it launches it. */
export interface FieldOverlayData {
  levelId: string;
  hints: readonly LevelHint[];
}

/** The camera fade events carry the duration and colour after the camera and effect. */
type FadeListener = (
  cam: Phaser.Cameras.Scene2D.Camera,
  effect: unknown,
  duration: number,
  red: number,
  green: number,
  blue: number
) => void;

/**
 * Everything fixed to the screen while the player is on site: the HUD chips,
 * the screen-edge markers, the alert banner, the first-run hints, the mission
 * prompt, the security-feed treatment and the DETAINED card. It sits on top of
 * the building scene with its own fitted UI camera and lays out in 960 by 540
 * units, which leaves the building's camera free to zoom the world without
 * moving or resizing any of this.
 *
 * The overlay has no logic of its own. The building launches it, receives the
 * objects through attachOverlay, and drives them from its own update. When the
 * building pauses it pauses this scene too, so the overlay's own tweens (an
 * alert banner, a hint easing in) hold still behind the pause badge. A paused
 * scene still draws, so the HUD keeps showing its last frame, and its resize
 * listener belongs to the game's scale manager, so a render scale change made
 * from the pause menu still re-fits it.
 */
export class FieldOverlayScene extends Phaser.Scene {
  hud!: FieldHud;
  alertBanner!: AlertBanner;
  edgeMarkers!: ScreenEdgeMarkers;
  hintSystem!: HintSystem;
  promptText!: Phaser.GameObjects.Text;
  feedTreatment!: FeedTreatment;

  constructor() {
    super('fieldOverlay');
  }

  create(data: FieldOverlayData): void {
    fitUiCamera(this);

    // The security-feed look over the finished picture: cool cast, faint static
    // and an alert-coloured vignette, all below the HUD.
    this.feedTreatment = new FeedTreatment(this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.feedTreatment.destroy());
    this.hud = new FieldHud(this);
    this.edgeMarkers = new ScreenEdgeMarkers(this);
    this.alertBanner = new AlertBanner(this);
    this.hintSystem = new HintSystem(this, data.levelId, data.hints);

    // The mission prompt, bottom centre.
    this.promptText = this.add
      .text(UI_WIDTH / 2, UI_HEIGHT - 28, '', {
        fontFamily: FONTS.mono,
        fontSize: '15px',
        color: PALETTE.amber,
        backgroundColor: PALETTE.base,
        padding: { x: 10, y: 4 },
      })
      .setVisible(false)
      .setOrigin(0.5)
      .setDepth(1000);

    const building = this.scene.get('building') as BuildingScene;
    this.mirrorFades(building.cameras.main);
    // The building's own fade in ran before this scene existed, so start ours here.
    fadeIn(this);
    building.attachOverlay(this);
  }

  /**
   * The DETAINED card: a red wash (only with screen shake on), a dark card,
   * the cause and the restart point. Wait for the player to continue.
   */
  showDetained(cause: string, resumeAt: string): void {
    const cx = UI_WIDTH / 2;
    const cy = UI_HEIGHT / 2;

    const shade = this.add.rectangle(cx, cy, UI_WIDTH, UI_HEIGHT, PALETTE_HEX.base, 0.72).setDepth(1998);
    onUiResize(this, extra => shade.setDisplaySize(UI_WIDTH + extra * 2, UI_HEIGHT));

    // The red wash is a sudden colour change, so it follows the screen-shake
    // setting like the DETAINED flash. Solid fill, object alpha eased up from
    // nothing: it swells in rather than snapping on.
    const wash = detainedWashPlan(getSettings().screenShake, JUICE.detained);
    if (wash) {
      const sheet = this.add
        .rectangle(cx, cy, UI_WIDTH, UI_HEIGHT, PALETTE_HEX.alarm, wash.fillAlpha)
        .setAlpha(wash.fromAlpha)
        .setDepth(1999);
      onUiResize(this, extra => sheet.setDisplaySize(UI_WIDTH + extra * 2, UI_HEIGHT));
      this.tweens.add({
        targets: sheet,
        alpha: wash.toAlpha,
        duration: wash.durationMs,
        ease: 'Quad.easeOut',
      });
    }

    const { base, text, alarm } = PALETTE_HEX;
    this.add.rectangle(cx, cy, 534, 260, base, 0.98).setDepth(2000);
    this.add.rectangle(215, cy, 4, 260, alarm).setDepth(2001);
    const line = (y: number, value: string, size: number, display = false) =>
      this.add.text(246, y, value, { fontFamily: display ? FONTS.display : FONTS.mono,
        fontSize: size + 'px', color: PALETTE.text }).setOrigin(0, 0.5).setDepth(2002);
    line(171, 'VISITOR PASS   /   A. REYES', 12);
    line(218, 'Detained', 55, true).setColor(PALETTE.alarm);
    line(262, cause, 14);
    this.add.rectangle(cx, 291, 468, 1, text, 0.34).setDepth(2001);
    line(318, 'Restart point    ' + resumeAt, 13);
    line(364, 'A  /  Enter  /  Click to continue', 15).setColor(PALETTE.amber);
  }

  /**
   * Keeps this scene's fades in step with the building's. The shared fade
   * helpers only fade one camera, so without this the HUD and the DETAINED
   * card would stay lit over a black world. The listeners hold on to the
   * camera they were added to: a detain restart gives the building a new
   * camera before this scene is stopped, so it must not be looked up again.
   */
  private mirrorFades(worldCam: Phaser.Cameras.Scene2D.Camera): void {
    const onFadeOut: FadeListener = (_cam, _effect, duration, red, green, blue) => {
      this.cameras.main.fadeOut(duration, red, green, blue);
    };
    const onFadeIn: FadeListener = (_cam, _effect, duration, red, green, blue) => {
      this.cameras.main.fadeIn(duration, red, green, blue);
    };
    worldCam.on(Phaser.Cameras.Scene2D.Events.FADE_OUT_START, onFadeOut);
    worldCam.on(Phaser.Cameras.Scene2D.Events.FADE_IN_START, onFadeIn);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      worldCam.off(Phaser.Cameras.Scene2D.Events.FADE_OUT_START, onFadeOut);
      worldCam.off(Phaser.Cameras.Scene2D.Events.FADE_IN_START, onFadeIn);
    });
  }
}
