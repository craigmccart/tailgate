import { describe, expect, it } from 'vitest';
import { effectToggle } from './effectToggle';

describe('effectToggle', () => {
  it('starts emitters when the setting turns on', () => {
    expect(effectToggle(false, true)).toBe('start');
  });
  it('stops emitters when the setting turns off', () => {
    expect(effectToggle(true, false)).toBe('stop');
  });
  it('does nothing while the setting is unchanged', () => {
    expect(effectToggle(true, true)).toBeNull();
    expect(effectToggle(false, false)).toBeNull();
  });
});
