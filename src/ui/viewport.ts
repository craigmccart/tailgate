/** Every scene lays itself out in this many units wide, whatever the canvas size. */
export const UI_WIDTH = 960;
/** Every scene lays itself out in this many units tall, whatever the canvas size. */
export const UI_HEIGHT = 540;
/** The canvas is never taller than this many device pixels, so a 4K screen stays smooth. */
export const MAX_CANVAS_HEIGHT = 1440;

/** The window and display facts that decide how big the canvas should be. */
export interface CanvasSizeInput {
  /** Window width in CSS pixels. */
  innerWidth: number;
  /** Window height in CSS pixels. */
  innerHeight: number;
  /** Device pixels per CSS pixel (1.75 on a 1440p monitor at 175 percent scaling). */
  devicePixelRatio: number;
  /** Player setting, 1 for full sharpness, lower for a cheaper, softer picture. */
  renderScale: number;
}

/**
 * Keep a 960 by 540 safe area for the menus. Wider windows reveal more of
 * the world horizontally. A tall window still fits the whole sheet by width.
 */
export function canvasSizeFor(input: CanvasSizeInput): { width: number; height: number } {
  // Avoid huge backing textures while a window is minimised or being dragged.
  const aspect = Math.min(4, Math.max(UI_WIDTH / UI_HEIGHT, input.innerWidth / Math.max(1, input.innerHeight)));
  const native = Math.min(input.innerWidth * input.devicePixelRatio / aspect,
    MAX_CANVAS_HEIGHT, 2560 / aspect);
  const height = Math.max(UI_HEIGHT, native * input.renderScale);
  return { width: toEven(height * aspect), height: toEven(height) };
}

function toEven(value: number): number {
  return 2 * Math.round(value / 2);
}

export function uiZoomFor(canvasWidth: number, canvasHeight = Infinity): number {
  return Math.min(canvasWidth / UI_WIDTH, canvasHeight / UI_HEIGHT);
}
