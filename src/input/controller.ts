import Phaser from 'phaser';
import { selectPad } from './padSelection';

let lastIndex = -1;

/**
 * Read the browser's live snapshot. Phaser caches disconnected pads and
 * ignores inputs with timestamps older than the current scene, including 0.
 * Use the same standard Xbox mapping on every screen, even after reconnect.
 */
export function readController(scene: Phaser.Scene) {
  let slots;
  try {
    slots = navigator.getGamepads?.();
  } catch {
    return undefined; // The host browser may have disabled gamepad access.
  }
  const pad = slots && selectPad(slots, lastIndex);
  if (!pad) return undefined;
  lastIndex = pad.index;
  const { axes, buttons } = pad;
  const pressed = (i: number) => buttons[i]?.pressed ?? false;
  if (buttons.some(b => b.pressed)) scene.input.emit('padbutton');
  return {
    leftStick: new Phaser.Math.Vector2(axes[0] || 0, axes[1] || 0),
    rightStick: new Phaser.Math.Vector2(axes[2] || 0, axes[3] || 0),
    up: pressed(12), down: pressed(13), left: pressed(14), right: pressed(15),
    A: pressed(0), B: pressed(1), X: pressed(2), R2: buttons[7]?.value ?? 0, buttons,
  };
}

export type Controller = NonNullable<ReturnType<typeof readController>>;
