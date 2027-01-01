import type { PictureArea, ThumbnailType } from './thumbnail.types';

/**
 * Where the network is fitted, whole: the picture's right side, clear of its words on the left and of its
 * edges, which a phone may crop.
 */
export const NETWORK_AREA: PictureArea = { left: 0.41, right: 0.96, top: 0.07, bottom: 0.93 };

/**
 * The size a thumbnail's words are laid out at, in CSS pixels: YouTube's 1280 × 720, as the thumbnails were
 * designed, scaled onto the picture, so the design's sizes hold at any.
 */
export const WORDS_LAYOUT = { width: 1280, height: 720 } as const;

/** The widest a line of words may be in that layout, px, so it stays clear of the network on the right. */
export const WORDS_WIDTH = 440;

/** A capital's average width in the words' type, as a share of its size: how a line's size is chosen to fit (`fittingSizeOf`). */
export const CAPITAL_WIDTH = 0.64;

/** The words' sizes in that layout, px: the title's and the hook's at most and at least, the year's. */
export const WORDS_SIZES = { title: 58, hook: 84, smallest: 40, year: 196 } as const;

/**
 * The words' type, RailLineage's wordmark's: Outfit, at its heavy weight, written in the studio's stylesheet
 * (`font-thumbnail`, `main.css`) and served by the studio as the theme's type is (`fontless`, `vite.config.ts`),
 * from its cache, so a picture is drawn the same every time.
 */
export const THUMBNAIL_TYPE: ThumbnailType = { name: 'Outfit', weight: 800 };

/** The face the page waits for before it says it is ready, so no word is drawn in another (`document.fonts.load`). */
export const THUMBNAIL_FACE = `${THUMBNAIL_TYPE.weight} 100px ${THUMBNAIL_TYPE.name}`;
