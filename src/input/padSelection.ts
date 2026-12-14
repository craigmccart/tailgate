import { MOVEMENT } from '../config/movement';
import { THROW } from '../config/throw';

type Pad = Pick<Gamepad, 'connected' | 'index' | 'axes' | 'buttons' | 'mapping'>;

/** Slots may be empty or occupied by an idle steering wheel or virtual pad. */
export function selectPad<T extends Pad>(slots: readonly (T | null)[], previous: number): T | undefined {
  const pads = slots.filter((pad): pad is T => !!pad?.connected && pad.buttons.length >= 10);
  const current = pads.find(p => p.index === previous);
  const active = (p: Pad) => p.buttons.some(b => b.pressed) ||
    Math.hypot(p.axes[0] || 0, p.axes[1] || 0) >= MOVEMENT.gamepad.deadzone ||
    Math.hypot(p.axes[2] || 0, p.axes[3] || 0) >= THROW.aimDeadzone;
  const standard = pads.filter(p => p.mapping === 'standard');
  return standard.find(p => p.buttons.some(b => b.pressed)) ??
    standard.find(active) ?? pads.find(active) ?? current ?? standard[0] ?? pads[0];
}
