import type { LineColor } from '@raillineage/engine/facts.types';
import { inkOn } from '@raillineage/utils/color.utils';

/**
 * A line's colour as CSS, in whichever theme the page is in: the browser picks by the page's
 * `color-scheme` (`theme.css`), so it changes with the theme without asking the network again.
 *
 * @param color - The line's colour in each theme.
 * @returns A `light-dark()` colour.
 */
export const lineColor = (color: LineColor): string => `light-dark(${color.light}, ${color.dark})`;

/**
 * The ink that reads on a line's colour, as a mark written on it is, in whichever theme the page is in:
 * dark on a light colour, white on a dark one (`inkOn`).
 *
 * @param color - The line's colour in each theme.
 * @returns A `light-dark()` colour.
 */
export const lineInk = (color: LineColor): string => lineColor({ light: inkOn(color.light), dark: inkOn(color.dark) });
