import type { CityLine } from '@raillineage/parser/city.types';
import type { LineColor } from '../facts/facts.types';

/**
 * A line's colour in each theme: its own, and on dark backgrounds its dark one.
 *
 * @param line - The line.
 * @returns Its colours.
 */
export const lineColorOf = ({ color, darkColor }: Pick<CityLine, 'color' | 'darkColor'>): LineColor => ({ light: color, dark: darkColor });
