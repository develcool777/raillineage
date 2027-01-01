import type { CaptionSize } from './captions.types';

/**
 * A caption's design pixel in the video, in `cqmin`, hundredths of its frame's shorter side: one pixel of a
 * 1080-pixel frame's, whatever size it records at, and wherever its frame is shown.
 */
const VIDEO_PX_CQMIN = 100 / 1080;

/**
 * How big a caption's design pixel is on each surface, as CSS: the site's at its own size, a phone's
 * smaller, the video's and its Short's larger, in the frame's own units.
 */
export const CAPTION_PX: Record<CaptionSize, string> = {
  site: '1px',
  phone: '0.82px',
  video: `${1.55 * VIDEO_PX_CQMIN}cqmin`,
  short: `${1.6 * VIDEO_PX_CQMIN}cqmin`,
};
