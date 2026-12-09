import type { Names } from '@raillineage/network/facts.types';
import type { ExpressionSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
import { basemapItalicFont } from './basemap.utils';
import type { Palette } from './theme.types';

/** A label's text, as MapLibre formats it. */
type LabelText = NonNullable<NonNullable<SymbolLayerSpecification['layout']>['text-field']>;

/**
 * Something's names in other languages, as a feature carries them for its label: one to a line.
 *
 * @param names - Its names.
 * @returns Its other names; `''` for none.
 */
export const localNames = (names: Names): string => names.otherNames.join('\n');

/**
 * A line of a label under the one before, or nothing where it has no text.
 *
 * @param text - The line's text.
 * @returns It, on a line of its own.
 */
const below = (text: ExpressionSpecification): ExpressionSpecification => ['case', ['==', text, ''], '', ['concat', '\n', text]];

/**
 * A label naming something, as every label on the map names it: its name; under it, its names in
 * other languages (the feature's `local`), smaller, in the basemap's italic and a shade softer, so they
 * read as the same name in another language rather than more of it; and under those, if asked, a
 * note, smaller and quieter still, in the colour of the basemap's own labels.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @param name - The first line: the feature's name, or more.
 * @param note - The note's text, `''` for none.
 * @returns The label's text.
 */
export const namedLabel = (map: MapLibreMap, palette: Palette, name: ExpressionSpecification, note?: ExpressionSpecification): LabelText => {
  const italic: ExpressionSpecification = ['literal', basemapItalicFont(map)];
  return [
    'format',
    name,
    {},
    below(['get', 'local']),
    { 'font-scale': 0.85, 'text-font': italic, 'text-color': palette.localLabel },
    ...(note ? [below(note), { 'font-scale': 0.8, 'text-color': palette.basemapText }] : []),
  ] as LabelText;
};

/**
 * A renamed station's tag, as it takes its new name: over it, small, that it is renamed, then the name
 * it had, quieter, as the basemap's own labels; then its new name, larger than any label on the map;
 * under that, its names in other languages, as `namedLabel` writes them.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @returns The tag's text.
 */
export const renameTagLabel = (map: MapLibreMap, palette: Palette): LabelText => {
  const italic: ExpressionSpecification = ['literal', basemapItalicFont(map)];
  return [
    'format',
    'RENAMED',
    { 'font-scale': 0.55, 'text-color': palette.basemapText },
    below(['get', 'former']),
    { 'font-scale': 0.8, 'text-color': palette.basemapText },
    below(['get', 'name']),
    { 'font-scale': 1.15 },
    below(['get', 'local']),
    { 'font-scale': 0.75, 'text-font': italic, 'text-color': palette.localLabel },
  ] as LabelText;
};
