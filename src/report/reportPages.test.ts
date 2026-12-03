import { describe, expect, it } from 'vitest';
import { ENGAGEMENT } from '../config/engagement';
import { OPERATIVE } from '../config/kiosk';
import {
  BYLINE_MAX_CHARS, canFlip, consultantByline, exportFileName, initialPageState, keyFlipDirection,
  markRevealDone, markerClickTarget, padFlipDirection, pageMarker, turnPage,
} from './reportPages';

const idle = { dpadLeft: false, dpadRight: false, l1: false, r1: false };

describe('report pages', () => {
  it('opens every report on page one with the reveal still running', () => {
    expect(initialPageState()).toEqual({ page: 0, revealDoneFrame: null });
    expect(pageMarker(0)).toBe('PAGE 1 OF 2');
    expect(pageMarker(1)).toBe('PAGE 2 OF 2');
  });

  it('does not flip on the frame the reveal finished, only after', () => {
    const s = markRevealDone(initialPageState(), 100);
    expect(canFlip(initialPageState(), 100, false)).toBe(false);
    expect(canFlip(s, 100, false)).toBe(false);
    expect(canFlip(s, 101, false)).toBe(true);
    expect(markRevealDone(s, 140).revealDoneFrame).toBe(100);
  });

  it('does not flip while exporting', () => {
    expect(canFlip(markRevealDone(initialPageState(), 1), 5, true)).toBe(false);
  });

  it('turns on rising edges only, so a button held on arrival does nothing', () => {
    const held = { ...idle, r1: true };
    expect(padFlipDirection(held, held)).toBe(0);
    expect(padFlipDirection(idle, { ...idle, r1: true })).toBe(1);
    expect(padFlipDirection(idle, { ...idle, dpadRight: true })).toBe(1);
    expect(padFlipDirection(idle, { ...idle, l1: true })).toBe(-1);
    expect(padFlipDirection(idle, { ...idle, dpadLeft: true })).toBe(-1);
    expect(padFlipDirection(idle, { ...idle, l1: true, r1: true })).toBe(0);
    expect(keyFlipDirection(true, false)).toBe(-1);
    expect(keyFlipDirection(true, true)).toBe(0);
  });

  it('clamps at both ends rather than wrapping', () => {
    expect(turnPage(0, -1)).toBe(0);
    expect(turnPage(0, 1)).toBe(1);
    expect(turnPage(1, 1)).toBe(1);
  });

  it('lets a mouse player reach page two and come back', () => {
    expect(markerClickTarget(0)).toBe(1);
    expect(markerClickTarget(1)).toBe(0);
  });

  it('fits the name and company on the CONSULTANT row', () => {
    const byline = consultantByline(OPERATIVE.fullName, ENGAGEMENT.consultant);
    expect(byline).toBe('ALEX REYES, S0N0FG0THAM CONSULTING');
    expect(byline.length).toBeLessThanOrEqual(BYLINE_MAX_CHARS);
  });

  it('keeps page one exports named as before and marks page two', () => {
    expect(exportFileName('ENG-2026-0417C', 0)).toBe('tailgate-engagement-ENG-2026-0417C.png');
    expect(exportFileName('ENG-2026-0417C', 1)).toBe('tailgate-engagement-ENG-2026-0417C-page2.png');
  });
});
