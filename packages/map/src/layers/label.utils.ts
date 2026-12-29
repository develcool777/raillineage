import type { Names } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { ExpressionSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
import { basemapItalicFont } from './basemap.utils';
import type { GoneLabelProperties, PointFeature } from './snapshot.types';
import { pointFeature } from './snapshot.utils';
import type { Palette } from './theme.types';

/** A label's text, as MapLibre formats it. */
type LabelText = NonNullable<NonNullable<SymbolLayerSpecification['layout']>['text-field']>;

/**
 * Something's names but the one leading (as the app's text puts them, `MapProps.text`), as a feature
 * carries them for its label under it: one to a line.
 *
 * @param names - Its names, the one leading as `name`.
 * @returns Its other names; `''` for none.
 */
export const othersOf = (names: Names): string => names.otherNames.join('\n');

/**
 * The labels of the stations gone for good, by their grey dots: each named, and when it closed.
 *
 * @param gone - The stations.
 * @param statuses - What each is, in the app's words (`MapText.status`).
 * @param namesOf - A station's names.
 * @param coordOf - Where a station is.
 * @returns Their features.
 */
export const goneLabelFeatures = (
  gone: readonly StationId[],
  statuses: ReadonlyMap<StationId, string>,
  namesOf: (station: StationId) => Names,
  coordOf: (station: StationId) => LngLat,
): PointFeature<GoneLabelProperties>[] =>
  gone.map(station => {
    const names = namesOf(station);
    return pointFeature(coordOf(station), { id: station, name: names.name, others: othersOf(names), status: statuses.get(station) ?? '' });
  });

/**
 * A line of a label under the one before, or nothing where it has no text.
 *
 * @param text - The line's text.
 * @returns It, on a line of its own.
 */
const below = (text: ExpressionSpecification): ExpressionSpecification => ['case', ['==', text, ''], '', ['concat', '\n', text]];

/**
 * A name, and under it its other names (the feature's `others`): in other languages, or in English
 * where the city's own leads; smaller, in the basemap's italic and their own colour, so they read as
 * the same name in another language rather than more of it.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param name - The first line.
 * @param othersColor - The other names' colour.
 * @returns The label's lines and their looks, as `format` takes them.
 */
const nameLines = (map: MapLibreMap, name: ExpressionSpecification, othersColor: string): (ExpressionSpecification | Record<string, unknown>)[] => [
  name,
  {},
  below(['get', 'others']),
  { 'font-scale': 0.85, 'text-font': ['literal', basemapItalicFont(map)], 'text-color': othersColor },
];

/**
 * A label naming something, as every label on the map names it: its name; under it, its names in
 * other languages, a shade softer than it. It names it, no more: what a change does to it is its
 * caption's, or its card's (`stationCardLabel`).
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @param name - The first line: the feature's name, or more.
 * @returns The label's text.
 */
export const namedLabel = (map: MapLibreMap, palette: Palette, name: ExpressionSpecification): LabelText =>
  ['format', ...nameLines(map, name, palette.otherNamesLabel)] as LabelText;

/**
 * A station's label on the map: named as every label is (`namedLabel`), and under that, smaller, what it
 * is where it is not simply served (the feature's `status`: "closed until August 2006"), in the colour
 * of a closure for a spell.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @returns The label's text.
 */
export const stationLabel = (map: MapLibreMap, palette: Palette): LabelText =>
  [
    'format',
    ...nameLines(map, ['get', 'name'], palette.otherNamesLabel),
    below(['get', 'status']),
    { 'font-scale': 0.8, 'text-color': palette.changes.stationSuspend },
  ] as LabelText;

/**
 * A station gone for good's label: named as every label is (`namedLabel`), and under that, smaller, when
 * it closed (the feature's `status`: "closed 1973"), all in grey.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @returns The label's text.
 */
export const goneLabel = (map: MapLibreMap, palette: Palette): LabelText =>
  ['format', ...nameLines(map, ['get', 'name'], palette.gone), below(['get', 'status']), { 'font-scale': 0.8, 'text-color': palette.gone }] as LabelText;

/**
 * A station's card, as it changes of its own while its change plays. Closing on lines running through
 * it, for good or for a spell, or back: over its name, small, in the colour of the kind of change, what
 * it does (`StationChange`'s words: "closes until 1926"); then its name, larger than any label on the
 * map; under that, its names in other languages, as `namedLabel` writes them. Renamed: the name it had
 * and its other names, softer; a solid arrow down in the colour of a rename; then its new name and its
 * other names as any card's, so it reads from what it was to what it is, whatever the letters.
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @returns The card's text.
 */
export const stationCardLabel = (map: MapLibreMap, palette: Palette): LabelText => {
  const italic: ExpressionSpecification = ['literal', basemapItalicFont(map)];
  const { stationResume, stationClose, stationSuspend, rename } = palette.changes;
  const changeColor: ExpressionSpecification = ['match', ['get', 'changeKind'], 'stationResume', stationResume, 'stationClose', stationClose, stationSuspend];
  const named = [
    below(['get', 'name']),
    { 'font-scale': 1.15 },
    below(['get', 'others']),
    { 'font-scale': 0.75, 'text-font': italic, 'text-color': palette.otherNamesLabel },
  ];
  return [
    'case',
    ['==', ['get', 'changeKind'], 'rename'],
    [
      'format',
      ['get', 'formerName'],
      { 'font-scale': 0.9, 'text-color': palette.otherNamesLabel },
      below(['get', 'formerOthers']),
      { 'font-scale': 0.65, 'text-font': italic, 'text-color': palette.otherNamesLabel },
      '\n\u{2B07}',
      { 'font-scale': 1, 'text-color': rename },
      ...named,
    ],
    ['format', ['upcase', ['get', 'change']], { 'font-scale': 0.55, 'text-color': changeColor }, ...named],
  ] as LabelText;
};
