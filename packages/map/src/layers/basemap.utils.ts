import type { FilterSpecification, LayerSpecification, MapOptions, Map as MapLibreMap } from 'maplibre-gl';
import { OVERLAY_PREFIX } from './ids.constants';
import { BARE_HIDDEN, DEFAULT_BASEMAP, FALLBACK_FONT, MISSING_NUMBER } from './theme.constants';
import type { BasemapShown, Palette } from './theme.types';

/**
 * How every map here takes its basemap: the default style, in which MapLibre eases nothing on a clock of
 * its own (its `transition` none, where MapLibre's default eases each paint value set over 300 ms), and
 * with no label fading in or out as it is placed (`fadeDuration`). So what a frame shows is that frame's
 * alone: a value set is the one drawn, and a name that changes, or moves from a step's label to its own,
 * shows in the frame it does, however the camera moves.
 *
 * @returns The map's options for it.
 */
export const basemapOptions = (): Pick<MapOptions, 'style' | 'fadeDuration' | 'transformStyle'> => ({
  style: DEFAULT_BASEMAP,
  fadeDuration: 0,
  transformStyle: (_previous, next) => ({ ...next, transition: { duration: 0, delay: 0 } }),
});

/**
 * The colour for a basemap fill.
 *
 * @param sourceLayer - The OpenMapTiles source layer.
 * @param palette - The theme's colours.
 * @returns The fill colour.
 */
const fillColor = (sourceLayer: string, palette: Palette): string => {
  if (sourceLayer === 'water') return palette.water;
  if (sourceLayer === 'building') return palette.building;
  if (sourceLayer === 'park' || sourceLayer === 'landcover') return palette.green;
  return palette.landuse;
};

/**
 * The colour for a basemap line.
 *
 * @param sourceLayer - The OpenMapTiles source layer.
 * @param layerId - The style layer's id, which names the road class.
 * @param palette - The theme's colours.
 * @returns The line colour.
 */
const lineColor = (sourceLayer: string, layerId: string, palette: Palette): string => {
  if (sourceLayer === 'waterway') return palette.water;
  if (sourceLayer === 'boundary') return palette.boundary;
  if (layerId.includes('rail')) return palette.rail;
  return /motorway|trunk|primary|major/.test(layerId) ? palette.majorRoad : palette.road;
};

/** A paint property's name, as MapLibre types it. */
type PaintProperty = Parameters<MapLibreMap['setPaintProperty']>[1];

/** A paint property's value, as MapLibre types it. */
type PaintValue = Parameters<MapLibreMap['setPaintProperty']>[2];

/**
 * Sets a paint property where the layer has it; not every layer has every property.
 *
 * @param map - The map.
 * @param layerId - The layer.
 * @param property - The paint property.
 * @param value - Its new value.
 */
const paintIfPresent = (map: MapLibreMap, layerId: string, property: PaintProperty, value: PaintValue): void => {
  try {
    map.setPaintProperty(layerId, property, value);
  } catch {
    // The layer has no such property: nothing to recolour.
  }
};

/**
 * What of its tiles a layer draws: the layer of the basemap's schema it takes its features from (`water`,
 * `transportation`…).
 *
 * @param layer - The style layer.
 * @returns Its source layer; none (`''`) for a layer of no tiles' own, a background or the network's.
 */
const sourceLayerOf = (layer: LayerSpecification): string => ('source-layer' in layer ? (layer['source-layer'] ?? '') : '');

/**
 * Whether a basemap layer names the city's streets and places: the labels a map shows or hides as it
 * is set. Its points of interest and house numbers are never shown, and the network's own labels are
 * not the basemap's.
 *
 * @param layer - The style layer.
 * @returns True for a street or place name layer.
 */
const namesStreets = (layer: LayerSpecification): boolean => {
  if (layer.type !== 'symbol' || layer.id.startsWith(OVERLAY_PREFIX)) return false;
  const sourceLayer = sourceLayerOf(layer);
  return sourceLayer !== 'poi' && sourceLayer !== 'housenumber';
};

/**
 * Whether a basemap layer draws what a bare basemap leaves out of the city (`BARE_HIDDEN`): its roads and
 * rails, buildings, borders and airports. Asked of a layer that names nothing, as a name is shown or hidden
 * as names are (`namesStreets`). The network's own layers are not the basemap's, though its buildings draw
 * the basemap's.
 *
 * @param layer - The style layer.
 * @returns True for a layer of them.
 */
const drawsDetail = (layer: LayerSpecification): boolean => !layer.id.startsWith(OVERLAY_PREFIX) && BARE_HIDDEN.has(sourceLayerOf(layer));

/**
 * Recolours one basemap layer; a label that is no street's or place's name is hidden.
 *
 * @param map - The map.
 * @param layer - The style layer.
 * @param palette - The theme's colours.
 */
const recolorLayer = (map: MapLibreMap, layer: LayerSpecification, palette: Palette): void => {
  const sourceLayer = sourceLayerOf(layer);
  switch (layer.type) {
    case 'background': {
      paintIfPresent(map, layer.id, 'background-color', palette.background);
      break;
    }
    case 'fill': {
      paintIfPresent(map, layer.id, 'fill-color', fillColor(sourceLayer, palette));
      paintIfPresent(map, layer.id, 'fill-outline-color', fillColor(sourceLayer, palette));
      break;
    }
    case 'fill-extrusion': {
      paintIfPresent(map, layer.id, 'fill-extrusion-color', palette.building);
      break;
    }
    case 'line': {
      paintIfPresent(map, layer.id, 'line-color', lineColor(sourceLayer, layer.id, palette));
      break;
    }
    case 'symbol': {
      if (!namesStreets(layer)) {
        map.setLayoutProperty(layer.id, 'visibility', 'none');
        break;
      }
      paintIfPresent(map, layer.id, 'text-color', palette.basemapText);
      paintIfPresent(map, layer.id, 'text-halo-color', palette.basemapHalo);
      paintIfPresent(map, layer.id, 'icon-opacity', 0);
      break;
    }
    default:
    // Another kind (a raster, hillshade or circles) keeps its own colours: no theme recolours it.
  }
};

/**
 * Shows the basemap as a map is set (`BasemapShown`): its street and place names as `streetLabels` says
 * (`namesStreets`), but none on a bare basemap, which shows the city's land and water alone, its roads and
 * rails, buildings, borders and airports hidden too (`drawsDetail`); all of them on a full one.
 *
 * @param map - The map, with its style loaded.
 * @param shown - Whether it names the streets, and how much of the city it shows.
 */
export const showBasemap = (map: MapLibreMap, shown: BasemapShown): void => {
  const full = shown.basemap === 'full';
  for (const layer of map.getStyle().layers) {
    if (namesStreets(layer)) map.setLayoutProperty(layer.id, 'visibility', full && shown.streetLabels ? 'visible' : 'none');
    else if (drawsDetail(layer)) map.setLayoutProperty(layer.id, 'visibility', full ? 'visible' : 'none');
  }
};

/**
 * Recolours an OpenMapTiles-schema basemap (OpenFreeMap, MapTiler…) to a palette, so the network is
 * the only colour on the map. Points of interest and house numbers are hidden; the rest shown as the
 * map is set (`showBasemap`): named never on the minimap, on the map as its props say.
 *
 * @param map - The map.
 * @param palette - The theme's colours.
 * @param shown - Whether it names the streets, and how much of the city it shows.
 */
export const recolorBasemap = (map: MapLibreMap, palette: Palette, shown: BasemapShown): void => {
  showBasemap(map, shown);
  for (const layer of map.getStyle().layers) {
    if (layer.id.startsWith(OVERLAY_PREFIX)) continue;
    recolorLayer(map, layer, palette);
    // A filter comparing a value some features lack (a road number's length) gets a stand-in for it.
    const filter = 'filter' in layer ? layer.filter : undefined;
    const guarded = filter === undefined ? undefined : guardMissingNumbers(filter);
    if (guarded !== filter) map.setFilter(layer.id, guarded as FilterSpecification);
  }
};

/** The comparisons a missing value fails: `<` and `<=` fail with a stand-in above any bound, `>` and `>=` with one below. */
const COMPARISONS: Record<string, 1 | -1> = { '<': 1, '<=': 1, '>': -1, '>=': -1 };

/**
 * A filter whose comparisons of a feature's value with a number hold up when the feature lacks the
 * value: `["<=", ["get", "ref_length"], 6]` becomes `["<=", ["coalesce", ["get", "ref_length"], 1e9], 6]`.
 * Either way it fails for such a feature; MapLibre only warns of the first. The same filter comes
 * back where nothing needs it, so it can be told apart.
 *
 * @param filter - A style layer's filter.
 * @returns The filter, guarded where it needs to be.
 */
export const guardMissingNumbers = (filter: unknown): unknown => {
  if (!Array.isArray(filter)) return filter;
  const [operator, ...operands] = filter as unknown[];
  const isGet = (operand: unknown) => Array.isArray(operand) && operand[0] === 'get';
  const direction = typeof operator === 'string' ? COMPARISONS[operator] : undefined;
  if (direction !== undefined && operands.length === 2) {
    const [left, right] = operands;
    if (isGet(left) && typeof right === 'number') return [operator, ['coalesce', left, direction * MISSING_NUMBER], right];
    if (isGet(right) && typeof left === 'number') return [operator, left, ['coalesce', right, -direction * MISSING_NUMBER]];
  }
  const inner = operands.map(guardMissingNumbers);
  return inner.every((operand, position) => operand === operands[position]) ? filter : [operator, ...inner];
};

/**
 * The fonts the basemap's own labels are written in, each a font stack its glyph server is sure to have.
 *
 * @param map - The map, with its style loaded.
 * @returns Its labels' font stacks, in the style's order.
 */
const basemapFonts = (map: MapLibreMap): string[][] =>
  map.getStyle().layers.flatMap(layer => {
    const font = layer.type === 'symbol' ? layer.layout?.['text-font'] : undefined;
    return Array.isArray(font) && font.every(name => typeof name === 'string') ? [font as string[]] : [];
  });

/**
 * Whether a font stack is italic.
 *
 * @param font - The font stack.
 * @returns Whether it is.
 */
const isItalic = (font: string[]): boolean => font.some(name => /italic/iu.test(name));

/**
 * The basemap's own upright font, which its glyph server is sure to have: not the italic it writes
 * water in, whatever its layers' order.
 *
 * @param map - The map, with its style loaded.
 * @returns A font stack.
 */
export const basemapFont = (map: MapLibreMap): string[] => basemapFonts(map).find(font => !isItalic(font)) ?? FALLBACK_FONT;

/**
 * The basemap's own italic, which it writes water in: its glyph server has it. A basemap with none
 * gives its upright font.
 *
 * @param map - The map, with its style loaded.
 * @returns A font stack.
 */
export const basemapItalicFont = (map: MapLibreMap): string[] => basemapFonts(map).find(isItalic) ?? basemapFont(map);
