import type { ChromeViewport } from '../chrome/chrome.types.ts';

/**
 * The window a thumbnail's page is drawn in: 16:9 and small, 512 × 288 CSS pixels, so the map's lines and
 * stations, drawn at their usual size, come out bold in the picture, as a thumbnail seen at phone size needs;
 * 7.5 device pixels to each, 3840 × 2160, the 4K YouTube recommends for a thumbnail.
 */
export const THUMBNAIL_VIEWPORT: ChromeViewport = { width: 512, height: 288, scale: 7.5 };

/** The picture's JPEG quality, 0..100. */
export const THUMBNAIL_QUALITY = 92;
