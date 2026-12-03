import { describe, expect, it } from 'vitest';
import credits from '../../CREDITS.md?raw';
import { OPERATIVE } from '../config/kiosk';
import { badgeIssued, portraitAvailable, portraitPlacement } from './operative';

describe('the operative', () => {
  it('carries the agreed names', () => {
    expect(OPERATIVE.badgeName).toBe('A. REYES');
    expect(OPERATIVE.fullName).toBe('Alex Reyes');
  });

  it('frames every photo at exactly 4:5', () => {
    for (const rect of Object.values(OPERATIVE.photo)) {
      expect(rect.w / rect.h).toBeCloseTo(OPERATIVE.portrait.aspect, 6);
    }
  });

  it('centre-crops a square portrait instead of stretching it', () => {
    const p = portraitPlacement(1024, 1024, OPERATIVE.photo.pause);
    expect(p.crop).toEqual({ x: 102, y: 0, w: 819, h: 1024 });
    expect(p.scale).toBeCloseTo(84 / 819, 6);
    expect(p.crop.h * p.scale).toBeCloseTo(105, 0);
    expect(p.x).toBeCloseTo(348 + 0.5 * (84 / 819), 6);
    expect(p.y).toBeCloseTo(190, 6);
  });

  it('centre-crops a tall portrait', () => {
    const p = portraitPlacement(1024, 1536, OPERATIVE.photo.report);
    expect(p.crop).toEqual({ x: 0, y: 128, w: 1024, h: 1280 });
    expect(p.scale).toBeCloseTo(96 / 1024, 6);
  });

  it('uses an exactly 4:5 source untouched', () => {
    const p = portraitPlacement(480, 600, OPERATIVE.photo.kiosk);
    expect(p.crop).toEqual({ x: 0, y: 0, w: 480, h: 600 });
    expect(p.x).toBeCloseTo(564, 6);
  });

  it('issues the kiosk badge once an engagement is picked or progress is saved', () => {
    expect(badgeIssued(null, false)).toBe(false);
    expect(badgeIssued('building-c', false)).toBe(true);
    expect(badgeIssued(null, true)).toBe(true);
  });

  it('never ships the portrait without its CREDITS line', () => {
    expect(typeof portraitAvailable()).toBe('boolean');
    if (portraitAvailable()) {
      expect(credits).toContain('public/assets/portrait/operative.png');
    }
  });
});
