import type { CaptionSize } from '~/utils/changes.types';

/** A caption's design pixel in the video, in `vmin`: one pixel of a 1080-pixel frame's short side, whatever size it records at. */
const VIDEO_PX_VMIN = 100 / 1080;

/**
 * How big a caption's design pixel is on each surface, as CSS: the site's at its own size, a phone's
 * smaller, the video's and its Short's larger, in the frame's own units.
 */
export const CAPTION_PX: Record<CaptionSize, string> = {
  site: '1px',
  phone: '0.82px',
  video: `${1.55 * VIDEO_PX_VMIN}vmin`,
  short: `${1.6 * VIDEO_PX_VMIN}vmin`,
};
