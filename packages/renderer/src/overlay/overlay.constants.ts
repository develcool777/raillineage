/** How strongly a band is shaded over the basemap, 0..255. */
export const COVERAGE_ALPHA = 150;

/** How strongly the rest of the city is tinted, so the uncovered part reads as city, 0..255. */
export const UNCOVERED_ALPHA = 28;

/** The grey the rest of the city is tinted. */
export const UNCOVERED_COLOR = '#808080';

/** How long coverage takes to fade in as it opens, seconds. */
export const COVERAGE_FADE_SECONDS = 0.6;

/**
 * How long coverage drawn with what it gains shows the earlier coverage alone once in, seconds, before
 * the gain spreads over it: long enough to read what was there.
 */
export const GAIN_HOLD_SECONDS = 1.2;

/** How long what coverage gains takes to spread out from the stations that bring it to its full reach, seconds. */
export const GAIN_SPREAD_SECONDS = 2.8;

/**
 * The colour what coverage gains is shaded in: a pale neutral, apart from the bands' one hue, so it reads
 * as new, and from every line's colour, which stays its own over it.
 */
export const GAIN_COLOR = '#dfe3ea';

/** How strongly what coverage gains is shaded, 0..255: lighter than a band, so the lines over it read. */
export const GAIN_ALPHA = 96;
