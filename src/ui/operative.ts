/**
 * The operative's photo and badge rules, kept free of Phaser so they can be
 * tested in node. Scenes only draw what these functions decide.
 */

/** A photo frame: centre x and y, width and height, in UI pixels. */
export interface PhotoRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

/**
 * Where to put the portrait: for an image with origin 0.5 placed at x, y,
 * cropped to `crop` in source pixels and scaled uniformly by `scale`, the crop
 * exactly fills the frame.
 */
export interface PortraitPlacement {
  crop: { x: number; y: number; w: number; h: number };
  scale: number;
  x: number;
  y: number;
}

/** Whether the portrait file existed when the build or dev server started. */
export function portraitAvailable(): boolean {
  return __HAS_OPERATIVE_PORTRAIT__;
}

/**
 * Centre-crops a source image to the frame's aspect and scales it to fill the
 * frame, so a square or tall picture is trimmed, never stretched.
 */
export function portraitPlacement(srcW: number, srcH: number, rect: PhotoRect): PortraitPlacement {
  const aspect = rect.w / rect.h;
  const crop = { x: 0, y: 0, w: srcW, h: srcH };
  if (srcW / srcH > aspect) {
    crop.w = Math.round(srcH * aspect);
    crop.x = Math.floor((srcW - crop.w) / 2);
  } else if (srcW / srcH < aspect) {
    crop.h = Math.round(srcW / aspect);
    crop.y = Math.floor((srcH - crop.h) / 2);
  }
  const scale = rect.w / crop.w;
  return {
    crop,
    scale,
    x: rect.cx - (crop.x + crop.w / 2 - srcW / 2) * scale,
    y: rect.cy - (crop.y + crop.h / 2 - srcH / 2) * scale,
  };
}

/**
 * The kiosk prints a visitor badge once an engagement has been picked this
 * session, or when saved progress shows a returning visitor.
 */
export function badgeIssued(activeLevelId: string | null, savedProgress: boolean): boolean {
  return activeLevelId !== null || savedProgress;
}
