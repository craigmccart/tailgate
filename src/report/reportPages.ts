/**
 * The Engagement Report's page model. Pure, no Phaser. Page one is the
 * original report; page two holds Controls assessed and the signature block.
 * Pages turn only once the reveal has finished (the stamp has landed), and
 * never on the very frame it finished, so a press that skipped the reveal
 * cannot also turn the page.
 */

export const REPORT_PAGE_COUNT = 2;

export interface PageState {
  /** The page on screen, from 0. */
  page: number;
  /** The game loop frame the reveal finished on, or null while it runs. */
  revealDoneFrame: number | null;
}

export interface PadFlipButtons {
  dpadLeft: boolean;
  dpadRight: boolean;
  l1: boolean;
  r1: boolean;
}

/** Every report opens on page one with the reveal still running. */
export function initialPageState(): PageState {
  return { page: 0, revealDoneFrame: null };
}

/** Records the frame the reveal finished. The first call wins. */
export function markRevealDone(state: PageState, frame: number): PageState {
  if (state.revealDoneFrame !== null) {
    return state;
  }
  return { ...state, revealDoneFrame: frame };
}

/** True once the reveal finished on an earlier frame and no export is running. */
export function canFlip(state: PageState, frame: number, exporting: boolean): boolean {
  return state.revealDoneFrame !== null && frame > state.revealDoneFrame && !exporting;
}

function sign(left: boolean, right: boolean): -1 | 0 | 1 {
  if (left === right) {
    return 0;
  }
  return left ? -1 : 1;
}

/**
 * The pad's page-turn direction from rising edges only, so a button already
 * held when the report opens does nothing. Left and right together cancel.
 */
export function padFlipDirection(prev: PadFlipButtons, now: PadFlipButtons): -1 | 0 | 1 {
  const left = (now.dpadLeft && !prev.dpadLeft) || (now.l1 && !prev.l1);
  const right = (now.dpadRight && !prev.dpadRight) || (now.r1 && !prev.r1);
  return sign(left, right);
}

/** The keyboard's direction; both inputs are already JustDown results. */
export function keyFlipDirection(left: boolean, right: boolean): -1 | 0 | 1 {
  return sign(left, right);
}

/** Turns the page, clamped to the first and last pages: no wrap. */
export function turnPage(page: number, dir: -1 | 0 | 1, count: number = REPORT_PAGE_COUNT): number {
  return Math.min(count - 1, Math.max(0, page + dir));
}

/** Where a click on the page marker goes: the next page, or back to the first. */
export function markerClickTarget(page: number, count: number = REPORT_PAGE_COUNT): number {
  return page >= count - 1 ? 0 : page + 1;
}

/** The footer's page marker, for example `PAGE 1 OF 2`. */
export function pageMarker(page: number, count: number = REPORT_PAGE_COUNT): string {
  return `PAGE ${page + 1} OF ${count}`;
}

/** The CONSULTANT row on page one: the full name, then the company. */
export function consultantByline(fullName: string, company: string): string {
  return `${fullName.toUpperCase()}, ${company}`;
}

/**
 * The longest byline the CONSULTANT row holds: 66 characters of 11px Plex Mono
 * between x 68 and the REF column at x 508, less the 12-character label.
 */
export const BYLINE_MAX_CHARS = 54;

/** The exported PNG's name. Page one keeps the name it always had. */
export function exportFileName(ref: string, page: number): string {
  return page === 0 ? `tailgate-engagement-${ref}.png` : `tailgate-engagement-${ref}-page${page + 1}.png`;
}
