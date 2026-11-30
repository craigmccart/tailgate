import { describe, expect, it } from 'vitest';
import { AimDisplayState } from './AimDisplayState';

describe('aim display controller timing', () => {
  it('keeps the last controller aim stable through the 150 ms release fade', () => {
    const state = new AimDisplayState();

    expect(
      state.update({
        dtMs: 16,
        controllerEngaged: true,
        aimClamped: true,
        mouseX: 0,
        mouseY: 0,
        aimX: 120,
        aimY: 80,
      })
    ).toEqual({ alpha: 1, aimX: 120, aimY: 80, clamped: true });
    expect(
      state.update({
        dtMs: 75,
        controllerEngaged: false,
        aimClamped: false,
        mouseX: 0,
        mouseY: 0,
        aimX: 500,
        aimY: 400,
      })
    ).toEqual({ alpha: 0.5, aimX: 120, aimY: 80, clamped: true });
  });

  it('lets genuine mouse movement take presentation ownership immediately', () => {
    const state = new AimDisplayState();
    state.update({
      dtMs: 16,
      controllerEngaged: true,
      aimClamped: true,
      mouseX: 10,
      mouseY: 10,
      aimX: 120,
      aimY: 80,
    });

    expect(
      state.update({
        dtMs: 16,
        controllerEngaged: false,
        aimClamped: false,
        mouseX: 11,
        mouseY: 10,
        aimX: 500,
        aimY: 400,
      })
    ).toEqual({ alpha: 1, aimX: 500, aimY: 400, clamped: false });
  });
});

describe('aim display mouse timing', () => {
  it('holds for 650 ms after movement and fades over the next 150 ms', () => {
    const state = new AimDisplayState();

    const base = { controllerEngaged: false, aimClamped: false, aimX: 400, aimY: 300 };
    expect(state.update({ ...base, dtMs: 16, mouseX: 10, mouseY: 10 }).alpha).toBe(0);
    expect(state.update({ ...base, dtMs: 16, mouseX: 11, mouseY: 10 }).alpha).toBe(1);
    expect(state.update({ ...base, dtMs: 650, mouseX: 11, mouseY: 10 }).alpha).toBe(1);
    expect(state.update({ ...base, dtMs: 75, mouseX: 11, mouseY: 10 }).alpha).toBeCloseTo(0.5);
    expect(state.update({ ...base, dtMs: 75, mouseX: 11, mouseY: 10 }).alpha).toBe(0);
  });

  it('keeps a stationary pointer hidden without prior movement', () => {
    const state = new AimDisplayState();

    const base = { controllerEngaged: false, aimClamped: false, aimX: 400, aimY: 300, mouseX: 40, mouseY: 24 };
    expect(state.update({ ...base, dtMs: 16 }).alpha).toBe(0);
    expect(state.update({ ...base, dtMs: 1000 }).alpha).toBe(0);
  });
});

describe('aim display clamp flag', () => {
  it('passes the mouse aim clamp straight through', () => {
    const state = new AimDisplayState();
    const base = { controllerEngaged: false, aimX: 400, aimY: 300, mouseY: 10 };
    state.update({ ...base, dtMs: 16, mouseX: 10, aimClamped: false });
    expect(state.update({ ...base, dtMs: 16, mouseX: 11, aimClamped: true }).clamped).toBe(true);
    expect(state.update({ ...base, dtMs: 16, mouseX: 12, aimClamped: false }).clamped).toBe(false);
  });
});
