import { readController } from '../input/controller';
import { MIX_CONTROLS, setMixVolume } from '../state/settings';
import Phaser from 'phaser';
import { applyMixVolumes, setAudioMasterVolume, setAudioMuted } from '../audio/AudioManager';
import { FONTS, PALETTE, PALETTE_HEX } from '../config/palette';
import {
  RENDER_SCALE_STEP,
  getSettings,
  setAssistMode,
  setExtraBrightness,
  setHudScale,
  setMasterVolume,
  setMuted,
  setRenderScale,
  setScreenEffects,
  setScreenShake,
} from '../state/settings';
import { MenuController } from '../ui/MenuController';
import { applyRenderScale, fitUiCamera, onUiResize } from '../ui/uiCamera';

/** Slider bounds and steps. The visibility floor maps 0..1 onto extraBrightness. */
const VOLUME_STEP = 0.05;
const HUD_MIN = 0.8;
const HUD_MAX = 1.4;
const HUD_STEP = 0.1;
const BRIGHT_MAX = 0.5;
const BRIGHT_STEP = 0.05;

/** Data passed in when the menu or pause screen launches settings. */
interface SettingsData {
  /** Scene key to resume and hand focus back to when settings closes. */
  returnScene: string;
}

/**
 * The settings sheet, launched as an overlay over a paused kiosk or pause badge.
 * Every control applies live and persists to localStorage immediately, so a
 * change survives a reload. Fully navigable on the pad: up/down to move, left/
 * right to change, A or Enter on Back, B or Escape to close.
 */
export class SettingsScene extends Phaser.Scene {
  private menu!: MenuController;
  private returnScene = 'menu';

  constructor() {
    super('settings');
  }

  create(data: SettingsData): void {
    fitUiCamera(this);
    this.returnScene = data?.returnScene ?? 'menu';

    // Dim the paused scene behind, then draw the settings card.
    const shade = this.add.rectangle(480, 270, 960, 540, PALETTE_HEX.base, 0.9);
    onUiResize(this, extra => shade.setDisplaySize(960 + extra * 2, 540));
    this.add
      .text(480, 74, 'SETTINGS', { fontFamily: FONTS.display, fontSize: '46px', color: PALETTE.amber })
      .setOrigin(0.5);
    this.add
      .text(480, 110, 'ACCESS PREFERENCES', {
        fontFamily: FONTS.mono,
        fontSize: '12px',
        color: PALETTE.text,
      })
      .setOrigin(0.5);
    this.add
      .rectangle(480, 304, 560, 348, 0x151a21)
      .setStrokeStyle(1, PALETTE_HEX.amber, 0.9);

    this.menu = new MenuController(
      this,
      [
        {
          kind: 'value',
          label: 'MASTER VOLUME',
          getDisplay: () => `${Math.round(getSettings().masterVolume * 100)}%`,
          adjust: (d) => this.setVolume(getSettings().masterVolume + d * VOLUME_STEP),
        },
        ...MIX_CONTROLS.map(key => ({
          kind: 'value' as const,
          label: key.replace('Volume', '').toUpperCase(),
          getDisplay: () => Math.round(getSettings()[key] * 100) + '%',
          adjust: (direction: number) => {
            setMixVolume(key, getSettings()[key] + direction * VOLUME_STEP);
            applyMixVolumes();
          },
        })),
        {
          kind: 'value',
          label: 'MUTE',
          getDisplay: () => (getSettings().muted ? 'ON' : 'OFF'),
          adjust: () => this.toggleMute(),
          repeatable: false,
        },
        {
          kind: 'value',
          label: 'HUD TEXT SCALE',
          getDisplay: () => `${getSettings().hudScale.toFixed(1)}x`,
          adjust: (d) =>
            setHudScale(this.clamp(getSettings().hudScale + d * HUD_STEP, HUD_MIN, HUD_MAX)),
        },
        {
          kind: 'value',
          label: 'SCREEN SHAKE',
          getDisplay: () => (getSettings().screenShake ? 'ON' : 'OFF'),
          adjust: () => setScreenShake(!getSettings().screenShake),
          repeatable: false,
        },
        {
          kind: 'value',
          label: 'SCREEN EFFECTS',
          getDisplay: () => (getSettings().screenEffects ? 'ON' : 'OFF'),
          adjust: () => setScreenEffects(!getSettings().screenEffects),
          repeatable: false,
        },
        {
          kind: 'value',
          label: 'VISIBILITY FLOOR',
          getDisplay: () => `${Math.round((getSettings().extraBrightness / BRIGHT_MAX) * 100)}%`,
          adjust: (d) =>
            setExtraBrightness(
              this.clamp(getSettings().extraBrightness + d * BRIGHT_STEP, 0, BRIGHT_MAX)
            ),
        },
        {
          kind: 'value',
          label: 'RENDER SCALE',
          getDisplay: () => `${Math.round(getSettings().renderScale * 100)}%`,
          adjust: (d) => this.changeRenderScale(d),
          // Three values, and each change rebuilds the canvas, so holding the key
          // should not keep firing it.
          repeatable: false,
        },
        {
          kind: 'value',
          label: 'ASSIST MODE',
          getDisplay: () => (getSettings().assistMode ? 'ON' : 'OFF'),
          adjust: () => setAssistMode(!getSettings().assistMode),
          repeatable: false,
        },
        { kind: 'action', label: 'BACK', onSelect: () => this.close() },
      ],
      // Twelve rows now, so the pitch tightens again to keep the whole list
      // inside the card, with the same margin above the first row as below the last.
      { x: 480, top: 155, rowHeight: 27, width: 420, labelSize: 17, valueSize: 16 },
      { onBack: () => this.close() }
    );

    this.add
      .text(
        480,
        498,
        'Left / Right change a value.  Everything saves automatically.  B or Esc goes back.',
        { fontFamily: FONTS.mono, fontSize: '11px', color: PALETTE.text }
      )
      .setOrigin(0.5);
  }

  update(): void {
    const pad = readController(this);
    this.menu.update(pad);
  }

  /** Sets volume in settings and applies it to the live mix in one step. */
  private setVolume(v: number): void {
    const clamped = this.clamp(v, 0, 1);
    setMasterVolume(clamped);
    setAudioMasterVolume(clamped);
  }

  /**
   * Steps the render scale and resizes the canvas to match. At either end of the
   * range the value does not move, so the canvas is left alone.
   */
  private changeRenderScale(dir: -1 | 1): void {
    const before = getSettings().renderScale;
    setRenderScale(before + dir * RENDER_SCALE_STEP);
    if (getSettings().renderScale !== before) applyRenderScale(this.game);
  }

  /** Flips mute in settings and on the live mix together. */
  private toggleMute(): void {
    const next = !getSettings().muted;
    setMuted(next);
    setAudioMuted(next);
  }

  private close(): void {
    this.scene.resume(this.returnScene);
    this.scene.stop();
  }

  private clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
  }
}
