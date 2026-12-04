import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl';
import {
  BASEMAP_BUILDINGS,
  BUILDINGS_FADE_MS,
  BUILDINGS_FULL_ZOOM,
  BUILDINGS_LIGHT_POSITION,
  BUILDINGS_OPACITY,
  BUILDINGS_RISE_ZOOM,
} from './buildings.constants';
import { LAYERS } from './ids.constants';
import { MapLayer } from './layer.service';
import type { Palette } from './theme.types';

/**
 * The basemap's own buildings standing in 3D, under the network: flat from afar, rising to their
 * heights as the camera comes down, lit from one side. Hidden until the map is first seen in 3D, they
 * fade in as it tilts and out as it lies flat, never there one frame and gone the next; faded out,
 * MapLibre draws none. A basemap without buildings has none.
 */
export class BuildingsLayer extends MapLayer {
  public constructor(map: MapLibreMap) {
    super(map);
  }

  /**
   * Adds the buildings, lying down, faded out.
   *
   * @param _font - Unused: nothing here is labelled.
   */
  public install(_font: string[]): void {
    if (!this.map.getSource(BASEMAP_BUILDINGS.source)) return;
    /**
     * A building's height in metres, rising with the zoom. One the basemap gives none of is the ground's:
     * no base stands on it, no top lies flat.
     *
     * @param property - Its top's or its bottom's.
     * @returns The expression.
     */
    const rising = (property: string): ExpressionSpecification => [
      'interpolate',
      ['linear'],
      ['zoom'],
      BUILDINGS_RISE_ZOOM,
      0,
      BUILDINGS_FULL_ZOOM,
      ['coalesce', ['get', property], 0],
    ];
    this.map.addLayer({
      id: LAYERS.buildings,
      type: 'fill-extrusion',
      source: BASEMAP_BUILDINGS.source,
      'source-layer': BASEMAP_BUILDINGS.sourceLayer,
      minzoom: BUILDINGS_RISE_ZOOM,
      layout: { visibility: 'none' },
      paint: {
        'fill-extrusion-height': rising('render_height'),
        'fill-extrusion-base': rising('render_min_height'),
        'fill-extrusion-opacity': 0,
        'fill-extrusion-opacity-transition': { duration: BUILDINGS_FADE_MS, delay: 0 },
      },
    });
  }

  /**
   * Colours the buildings as the theme has them standing, and lights them: the map's one light, which
   * nothing else standing uses.
   *
   * @param palette - The theme's colours.
   */
  public applyPalette(palette: Palette): void {
    if (!this.map.getLayer(LAYERS.buildings)) return;
    this.map.setPaintProperty(LAYERS.buildings, 'fill-extrusion-color', palette.standingBuilding);
    this.map.setLight({ anchor: 'map', position: BUILDINGS_LIGHT_POSITION, color: palette.buildingLight, intensity: palette.buildingLightIntensity });
  }

  /**
   * Stands the buildings up, fading in, or lays them down, fading out.
   *
   * @param shown - Whether they stand.
   */
  public show(shown: boolean): void {
    if (!this.map.getLayer(LAYERS.buildings)) return;
    if (shown) this.map.setLayoutProperty(LAYERS.buildings, 'visibility', 'visible');
    this.map.setPaintProperty(LAYERS.buildings, 'fill-extrusion-opacity', shown ? BUILDINGS_OPACITY : 0);
  }
}
