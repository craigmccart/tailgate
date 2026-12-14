import { expect, it } from 'vitest';
import { selectPad } from './padSelection';

function pad(index: number, pressed = false) {
  return { index, connected: true, mapping: 'standard' as const, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed, touched: pressed, value: Number(pressed) })) };
}

it('finds a pad in a sparse slot and follows live input after reconnect', () => {
  const first = pad(0);
  const xbox = pad(2);
  expect(selectPad([null, null, xbox], -1)).toBe(xbox);
  xbox.axes[2] = -0.8;
  expect(selectPad([first, null, xbox], 0)).toBe(xbox);
  expect(selectPad([pad(0, true), null, xbox], 2)?.index).toBe(0);
  expect(selectPad([{ ...first, connected: false }, null], 0)).toBeUndefined();
  expect(selectPad([null, pad(1)], 0)?.index).toBe(1);
});
