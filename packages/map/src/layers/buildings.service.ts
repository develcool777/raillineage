import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { VIEW_TILT_MS } from '../planning/camera.constants';
import { standingAfter } from '../planning/camera.utils';
import { FrameSpan } from '../support/frameSpan.service';
import { BASEMAP_BUILDINGS, BUILDINGS_FULL_ZOOM, BUILDINGS_LIGHT_POSITION, BUILDINGS_OPACITY, BUILDINGS_RISE_ZOOM } from './buildings.constants';
import { LAYERS } from './ids.constants';
import { MapLayer } from './layer.service';
import type { Palette } from './theme.types';

/** A fade the buildings are in: from how far they stood to how far they are to stand, from the frame it starts on. */
type BuildingsFade = { from: number; to: number; span: FrameSpan };

/**
 * The basemap's own buildings standing in 3D, under the network: flat from afar, rising to their
 * heights as the camera comes down, lit from one side. Hidden until they first stand, they rise as the
 * map tilts into 3D and lie down as it lies flat, never there one frame and gone the next, as the tilt
 * does (`standingAfter`), from wherever they stood: on the frames' clock, from the frame the fade starts
 * on; or, in a film, as far as it has them at its time (`Film.standingAt`). A paint value each frame it
 * changes: MapLibre takes any value set as a change to paint, so a frame drawn again at its time asks
 * for none (`TransitMap.drawn`). Lying down, MapLibre draws none. A basemap without buildings has none.
 */
export class BuildingsLayer extends MapLayer {
  /** How far they stand as last drawn: 0 lying down, 1 standing, as solid as `BUILDINGS_OPACITY`. */
  private standing = 0;
  /** The fade they are in on the frames' clock; `null` standing still. */
  private fade: BuildingsFade | null = null;
  /** They have stood: MapLibre draws them from then on. */
  private shown = false;

  public constructor(map: MapLibreMap) {
    super(map);
  }

  /** Whether they are fading in or out, so the next frame differs. */
  public get fading(): boolean {
    return this.fade !== null;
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
   * Stands the buildings up, fading in, or lays them down, fading out, from the next frame on.
   *
   * @param shown - Whether they stand.
   */
  public show(shown: boolean): void {
    if (!this.map.getLayer(LAYERS.buildings)) return;
    const to = shown ? 1 : 0;
    this.fade = to === (this.fade?.to ?? this.standing) ? this.fade : { from: this.standing, to, span: new FrameSpan() };
  }

  /**
   * Draws them as far as they stand at a frame: as a film has them at its time; else as their fade has
   * them, over the tilt's time from the frame it started on.
   *
   * @param now - The frame's time, ms, on the frames' clock.
   * @param filmed - How far a film has them stand at its time, 0 to 1; `null` for no film.
   */
  public draw(now: number, filmed: number | null): void {
    if (!this.map.getLayer(LAYERS.buildings)) return;
    if (filmed !== null) this.fade = null;
    const standing = filmed ?? this.faded(now);
    if (standing === this.standing) return;
    if (!this.shown) this.map.setLayoutProperty(LAYERS.buildings, 'visibility', 'visible');
    this.shown = true;
    this.standing = standing;
    this.map.setPaintProperty(LAYERS.buildings, 'fill-extrusion-opacity', standing * BUILDINGS_OPACITY);
  }

  /**
   * How far they stand on their fade at a frame, which ends once over.
   *
   * @param now - The frame's time, ms, on the frames' clock.
   * @returns How far, 0 to 1: as they stand with no fade.
   */
  private faded(now: number): number {
    const { fade } = this;
    if (!fade) return this.standing;
    const elapsed = fade.span.elapsed(now);
    if (elapsed >= VIEW_TILT_MS) this.fade = null;
    return standingAfter(fade.from, fade.to, elapsed);
  }
}
