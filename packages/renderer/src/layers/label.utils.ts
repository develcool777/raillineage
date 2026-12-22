import type { LngLat } from '@raillineage/core/geometry.types';
import type { Names } from '@raillineage/network/facts.types';
import type { StationId } from '@raillineage/schema/network.types';
import type { ExpressionSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
import { basemapBoldFont, basemapFont, basemapItalicFont } from './basemap.utils';
import type { GoneLabelProperties, PointFeature } from './snapshot.types';
import { pointFeature } from './snapshot.utils';
import type { Palette } from './theme.types';

/** A label's text, as MapLibre formats it. */
type LabelText = NonNullable<NonNullable<SymbolLayerSpecification['layout']>['text-field']>;

/**
 * Something's names but the one leading (`MapProps.nameLead`), as a feature carries them for its label
 * under it: one to a line.
 *
 * @param names - Its names, the one leading as `name`.
 * @returns Its other names; `''` for none.
 */
export const othersOf = (names: Names): string => names.otherNames.join('\n');

/**
 * The labels of the stations gone for good, by their grey dots: each named, and when it closed.
 *
 * @param gone - The stations.
 * @param statuses - What each is, said: "closed 1973".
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

/** A station renamed in the step playing: the feature carries the name it had. */
export const RENAMED: ExpressionSpecification = ['!=', ['get', 'formerName'], ''];

/** A name's letters as a reader sees them: a letter with its accents one, however many code points it takes. */
const LETTERS = new Intl.Segmenter('en', { granularity: 'grapheme' });

/**
 * A name struck through, as a label writes it: each letter with a long stroke laid over it.
 *
 * @param name - The name.
 * @returns It, struck through.
 */
export const struckThrough = (name: string): string => Array.from(LETTERS.segment(name), ({ segment }) => `${segment}\u{336}`).join('');

/**
 * A station's label on the map: named as every label is (`namedLabel`), and under that, smaller, what it
 * is where it is not simply served (the feature's `status`: "closed until August 2006"), in the colour
 * of a closure for a spell. Renamed in the step playing, it changes in place: its new name bold, the one
 * it had struck through under it in the colour of a rename, until the step ends and it is the station's
 * name alone.
 *
 * @param map - The map, with its style loaded: its fonts.
 * @param palette - The theme's colours.
 * @returns The label's text.
 */
export const stationLabel = (map: MapLibreMap, palette: Palette): LabelText => {
  const [name, , ...others] = nameLines(map, ['get', 'name'], palette.otherNamesLabel);
  const font: ExpressionSpecification = ['case', RENAMED, ['literal', basemapBoldFont(map)], ['literal', basemapFont(map)]];
  return [
    'format',
    name,
    { 'text-font': font },
    ...others,
    below(['case', RENAMED, ['get', 'formerName'], ['get', 'status']]),
    { 'font-scale': 0.8, 'text-color': ['case', RENAMED, palette.changes.rename, palette.changes.stationSuspend] },
  ] as LabelText;
};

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
 * A station's card, as it opens or closes on lines running through it: over its name, small, in the
 * colour of the kind of change, what it does (`StationChange`'s words: "closes until 1926"); then its
 * name, larger than any label on the map; under that, its names in other languages, as `namedLabel`
 * writes them. A station renamed has none: its own label changes (`stationLabel`).
 *
 * @param map - The map, with its style loaded: its italic.
 * @param palette - The theme's colours.
 * @returns The card's text.
 */
export const stationCardLabel = (map: MapLibreMap, palette: Palette): LabelText => {
  const italic: ExpressionSpecification = ['literal', basemapItalicFont(map)];
  const { infill, stationResume, stationClose, stationSuspend } = palette.changes;
  const changeColor: ExpressionSpecification = [
    'match',
    ['get', 'changeKind'],
    'infill',
    infill,
    'stationResume',
    stationResume,
    'stationClose',
    stationClose,
    stationSuspend,
  ];
  return [
    'format',
    ['upcase', ['get', 'change']],
    { 'font-scale': 0.55, 'text-color': changeColor },
    below(['get', 'name']),
    { 'font-scale': 1.15 },
    below(['get', 'others']),
    { 'font-scale': 0.75, 'text-font': italic, 'text-color': palette.otherNamesLabel },
  ] as LabelText;
};
