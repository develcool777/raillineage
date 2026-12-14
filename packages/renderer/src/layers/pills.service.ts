import type { LineId } from '@raillineage/schema/network.types';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { toHundredth } from '../support/drawing.utils';
import { cardImage } from './card.utils';
import { CARD_IMAGE, LAYERS, SOURCES } from './ids.constants';
import { MapLayer } from './layer.service';
import type { NetworkSnapshot } from './snapshot.types';
import { byZoom, marksOpacity } from './style.utils';
import type { Palette } from './theme.types';

/**
 * When each stretch closed for a spell is back, written on it: a pill between two stations at its
 * middle, edged in its line's colour, over the stations, so their names make room for it rather than
 * covering it.
 */
export class PillLayer extends MapLayer {
  /** The lines in focus, the rest faded; `null` when every line is. */
  private focused: LineId[] | null = null;
  /** How strongly the pill of the spell the step playing starts or ends shows, to a hundredth, as last set. */
  private shown = 1;

  public constructor(map: MapLibreMap) {
    super(map);
  }

  /**
   * Adds the pills' layer.
   *
   * @param font - A font stack the basemap's glyph server has.
   */
  public install(font: string[]): void {
    this.addSource(SOURCES.pills);
    this.addImage(CARD_IMAGE.id, cardImage);
    this.map.addLayer({
      id: LAYERS.pills,
      type: 'symbol',
      source: SOURCES.pills,
      layout: {
        'text-field': ['get', 'label'],
        'text-font': font,
        'text-size': byZoom(10, 12),
        // On one line, in ems wide enough for the longest it says ("closed until September 2006").
        'text-max-width': 40,
        'text-allow-overlap': true,
        'icon-image': CARD_IMAGE.id,
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [3, 8, 3, 8],
        'icon-allow-overlap': true,
      },
      paint: { 'icon-halo-color': ['get', 'color'], 'icon-halo-width': 1 },
    });
    this.apply();
  }

  /**
   * Stands a pill as a station's card stands: its text in the labels' colour, on their halo's.
   *
   * @param palette - The theme's colours.
   */
  public applyPalette(palette: Palette): void {
    this.map.setPaintProperty(LAYERS.pills, 'text-color', palette.label);
    this.map.setPaintProperty(LAYERS.pills, 'icon-color', palette.labelHalo);
  }

  /**
   * Brings some lines' pills forward and fades the rest, or shows every one alike.
   *
   * @param lineIds - The lines in focus; `null` for every line.
   */
  public focus(lineIds: LineId[] | null): void {
    this.focused = lineIds;
    this.apply();
  }

  /**
   * Shows the pill of the spell the step playing starts or ends as strongly as it says: a paint value.
   *
   * @param shown - How strongly, 0..1.
   */
  public marks(shown: number): void {
    const rounded = toHundredth(shown);
    if (rounded === this.shown) return;
    this.shown = rounded;
    this.apply();
  }

  /**
   * Writes the pills of a snapshot of the network.
   *
   * @param snapshot - What is on the map.
   */
  public update(snapshot: NetworkSnapshot): void {
    this.setData(SOURCES.pills, snapshot.pills);
  }

  /** Sets the pills' opacity: by the lines in focus, and as the step playing shows its own. */
  private apply(): void {
    const opacity = marksOpacity(this.focused, this.shown);
    this.map.setPaintProperty(LAYERS.pills, 'icon-opacity', opacity);
    this.map.setPaintProperty(LAYERS.pills, 'text-opacity', opacity);
  }
}
