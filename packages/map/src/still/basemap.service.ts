import { required } from '@raillineage/utils/required.utils';
import { type LineLayerSpecification, Map as MapLibreMap, setWorkerUrl } from 'maplibre-gl';
import { basemapOptions, recolorBasemap } from '../layers/basemap.utils';
import { LINE_LAYOUT } from '../layers/ids.constants';
import { PALETTES } from '../layers/theme.constants';
import { isDrawn } from '../support/drawing.utils';
import { STILL_LINE_WIDTH, STILL_TRACK } from './basemap.constants';
import type { BasemapStillOptions, StillTrack } from './basemap.types';

/**
 * A still of the basemap with a network's track over it, for a picture of it: the map's own basemap in a theme's
 * colours, its streets named, framed once, as it is made, round the box it is given, in the element it is given,
 * laid out at the picture's size and drawn at the page's pixels; the track drawn over it once its style has loaded.
 * It moves no more, and says when all of it is drawn (`drawn`), for the page it is in to be taken. Browser only.
 */
export class BasemapStill {
  /** Its map. */
  private readonly map: MapLibreMap;
  /** Its style has loaded and been recoloured, and its track drawn over it. */
  private styled = false;

  public constructor(options: BasemapStillOptions) {
    if (options.workerUrl) setWorkerUrl(options.workerUrl);
    const createMap = options.createMap ?? (mapOptions => new MapLibreMap(mapOptions));
    this.map = createMap({ container: options.container, ...basemapOptions(), interactive: false, attributionControl: false });
    const { bounds, padding, maxZoom } = options;
    this.map.jumpTo(required(this.map.cameraForBounds(bounds, { padding, maxZoom }), 'a view of the box'));
    this.map.once('style.load', () => {
      recolorBasemap(this.map, PALETTES[options.theme], { streetLabels: true, basemap: 'full' });
      this.drawTrack(options.track);
      this.styled = true;
    });
  }

  /** Whether all of it is drawn: its style loaded, its track over it, and all of it painted, its tiles in (`isDrawn`). */
  public get drawn(): boolean {
    return this.styled && isDrawn(this.map);
  }

  /** Takes it down. */
  public destroy(): void {
    this.map.remove();
  }

  /**
   * Draws its track over the basemap, solid and dashed.
   *
   * @param track - Each line's track, bottom first.
   */
  private drawTrack(track: readonly StillTrack[]): void {
    const features = track.map(line => ({
      type: 'Feature' as const,
      properties: { color: line.color, dashed: line.dashed === true },
      geometry: { type: 'MultiLineString' as const, coordinates: line.paths },
    }));
    this.map.addSource(STILL_TRACK.source, { type: 'geojson', data: { type: 'FeatureCollection', features } });
    const paint: LineLayerSpecification['paint'] = { 'line-color': ['get', 'color'], 'line-width': STILL_LINE_WIDTH };
    this.map.addLayer({ id: STILL_TRACK.solid, type: 'line', source: STILL_TRACK.source, filter: ['!', ['get', 'dashed']], layout: LINE_LAYOUT, paint });
    this.map.addLayer({
      id: STILL_TRACK.dashed,
      type: 'line',
      source: STILL_TRACK.source,
      filter: ['get', 'dashed'],
      layout: { 'line-join': 'round' },
      paint: { ...paint, 'line-dasharray': [2, 1.6] },
    });
  }
}
