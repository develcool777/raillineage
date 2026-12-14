import type { LineId } from '@raillineage/schema/network.types';
import type { FilterSpecification, Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';
import type { StepDrawing } from '../steps/animation.types';
import { toHundredth } from '../support/drawing.utils';
import {
  BOLD_PLANNED_DASHES,
  GONE_OPACITY,
  GROWING_SOURCE_MAX_ZOOM,
  LAYERS,
  LINE_LAYOUT,
  PAUSE_BADGE_SPACING,
  PAUSE_IMAGES,
  PAUSED_OPACITY,
  PLANNED_DASHES,
  SOURCES,
} from './ids.constants';
import { MapLayer } from './layer.service';
import { pauseBadgeImage, pauseBarsImage } from './pauses.utils';
import type { NetworkSnapshot } from './snapshot.types';
import { byZoom, focusedOpacity, highlightedOpacity, highlightedWidth, marksOpacity, sideBySideOffset } from './style.utils';
import type { Palette } from './theme.types';

/** How opaque each of the layer's line layers is with every line in focus; the glow's is the theme's. */
const FULL_OPACITY = {
  [LAYERS.gone]: GONE_OPACITY,
  [LAYERS.paused]: PAUSED_OPACITY,
  [LAYERS.lines]: 1,
  [LAYERS.planned]: 0.85,
  [LAYERS.transferCasing]: 1,
  [LAYERS.transferCore]: 1,
} as const;

/** A spell's badges along its track and beside stations, and their bars. */
const PAUSE_BADGE_LAYERS = [LAYERS.pauseBadges, LAYERS.pauseBars, LAYERS.interchangePauseBadges, LAYERS.interchangePauseBars] as const;

/**
 * A spell's badges stand upright, whichever way its track runs, and take no room from the labels; one
 * falling where something over it is placed gives way: a station's name, a pill, a line's badge beside
 * a station. Its disc and its bars are images of one size, so they give way together.
 */
const PAUSE_BADGE_LAYOUT = {
  'symbol-placement': 'line',
  'symbol-spacing': PAUSE_BADGE_SPACING,
  'icon-size': byZoom(0.6, 1),
  'icon-rotation-alignment': 'viewport',
  'icon-pitch-alignment': 'viewport',
  'icon-allow-overlap': false,
  'icon-ignore-placement': true,
} as const;

/**
 * A line's badge beside a station, smaller, set off towards its track: turned with the map, bars and
 * all, so it stays on that side as the camera turns; standing up as the map tilts. Always drawn, it
 * takes its room from the badges along the track, placed after it.
 */
const INTERCHANGE_PAUSE_LAYOUT: SymbolLayerSpecification['layout'] = {
  'icon-size': byZoom(0.5, 0.85),
  'icon-offset': ['get', 'offset'],
  'icon-rotation-alignment': 'map',
  'icon-pitch-alignment': 'viewport',
  'icon-allow-overlap': true,
  'icon-ignore-placement': false,
};

/** How wide planned track is, by zoom: built track's, or wider drawn bold, for what its gaps take away. */
const PLANNED_WIDTHS = { usual: [2.2, 5.5], bold: [3.4, 8] } as const;

/**
 * The network already on the map: every open line, with a soft glow beneath, track gone for good thin
 * and grey under them all, its stations grey dots, track closed for a spell faded in its place, with its pause badges (‖) along it and beside a station
 * where only the rest of its lines call,
 * planned track dashed in its line's colour, and transfers between
 * stations as links drawn like an interchange's ring.
 */
export class NetworkLayer extends MapLayer {
  /** The lines in focus, the rest faded; `null` when every line is. */
  private focused: LineId[] | null = null;
  /** The glow's opacity in the current theme. */
  private glowOpacity = 0;
  /** Whether planned track is drawn bold. */
  private plansBold = false;
  /** How strongly the badges of the spell the step playing starts or ends show, to a hundredth, as last set. */
  private marksShown = 1;

  public constructor(map: MapLibreMap) {
    super(map);
  }

  /** Adds the gone, paused, glow, line, planned and transfer layers, and a spell's badges. */
  public install(): void {
    this.addSource(SOURCES.gone);
    this.addSource(SOURCES.goneStations);
    this.addSource(SOURCES.paused);
    this.addSource(SOURCES.pauses);
    this.addSource(SOURCES.interchangePauses);
    this.addSource(SOURCES.lines);
    this.addSource(SOURCES.planned);
    this.addSource(SOURCES.transfers);
    // Gone for good: no line's colour, thinner, its stations shrunk to dots.
    this.map.addLayer({ id: LAYERS.gone, type: 'line', source: SOURCES.gone, layout: LINE_LAYOUT, paint: { 'line-width': byZoom(1.2, 2.4) } });
    this.map.addLayer({ id: LAYERS.goneStations, type: 'circle', source: SOURCES.goneStations, paint: { 'circle-radius': byZoom(2.2, 5) } });
    // Away for a spell: its line's colour, faded, in its place.
    this.map.addLayer({
      id: LAYERS.paused,
      type: 'line',
      source: SOURCES.paused,
      layout: LINE_LAYOUT,
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(2.2, 5.5), 'line-offset': sideBySideOffset() },
    });
    this.map.addLayer({
      id: LAYERS.glow,
      type: 'line',
      source: SOURCES.lines,
      layout: LINE_LAYOUT,
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(6, 18), 'line-blur': byZoom(5, 14), 'line-offset': sideBySideOffset() },
    });
    this.map.addLayer({
      id: LAYERS.lines,
      type: 'line',
      source: SOURCES.lines,
      layout: LINE_LAYOUT,
      paint: { 'line-color': ['get', 'color'], 'line-width': byZoom(2.2, 5.5), 'line-offset': sideBySideOffset() },
    });
    // Not built yet: the line's colour, broken, and no glow.
    this.map.addLayer({
      id: LAYERS.planned,
      type: 'line',
      source: SOURCES.planned,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': byZoom(...PLANNED_WIDTHS.usual),
        'line-offset': sideBySideOffset(),
        'line-opacity': FULL_OPACITY[LAYERS.planned],
        'line-dasharray': PLANNED_DASHES,
      },
    });
    // A link between two interchange dots: the dots' ring colour round their white fill.
    this.map.addLayer({ id: LAYERS.transferCasing, type: 'line', source: SOURCES.transfers, layout: LINE_LAYOUT, paint: { 'line-width': byZoom(5, 11) } });
    this.map.addLayer({
      id: LAYERS.transferCore,
      type: 'line',
      source: SOURCES.transfers,
      layout: LINE_LAYOUT,
      paint: { 'line-color': '#ffffff', 'line-width': byZoom(2.5, 6) },
    });
    this.installPauseBadges();
  }

  /**
   * Adds a spell's badges along its track: a disc in its line's colour with bars (‖) on it in ink that
   * reads there. Its pill is the `PillLayer`'s, over the stations.
   *
   */
  private installPauseBadges(): void {
    this.addImage(PAUSE_IMAGES.badge, pauseBadgeImage);
    this.addImage(PAUSE_IMAGES.bars, pauseBarsImage);
    const along: FilterSpecification = ['==', ['geometry-type'], 'LineString'];
    this.map.addLayer({
      id: LAYERS.pauseBadges,
      type: 'symbol',
      source: SOURCES.pauses,
      filter: along,
      layout: { ...PAUSE_BADGE_LAYOUT, 'icon-image': PAUSE_IMAGES.badge },
      paint: { 'icon-color': ['get', 'color'] },
    });
    this.map.addLayer({
      id: LAYERS.pauseBars,
      type: 'symbol',
      source: SOURCES.pauses,
      filter: along,
      layout: { ...PAUSE_BADGE_LAYOUT, 'icon-image': PAUSE_IMAGES.bars },
      paint: { 'icon-color': ['get', 'ink'] },
    });
    this.map.addLayer({
      id: LAYERS.interchangePauseBadges,
      type: 'symbol',
      source: SOURCES.interchangePauses,
      layout: { ...INTERCHANGE_PAUSE_LAYOUT, 'icon-image': PAUSE_IMAGES.badge },
      paint: { 'icon-color': ['get', 'color'] },
    });
    this.map.addLayer({
      id: LAYERS.interchangePauseBars,
      type: 'symbol',
      source: SOURCES.interchangePauses,
      layout: { ...INTERCHANGE_PAUSE_LAYOUT, 'icon-image': PAUSE_IMAGES.bars },
      paint: { 'icon-color': ['get', 'ink'] },
    });
  }

  /**
   * Sets the glow's strength for the theme.
   *
   * @param palette - The theme's colours.
   */
  public applyPalette(palette: Palette): void {
    this.glowOpacity = palette.glowOpacity;
    this.map.setPaintProperty(LAYERS.gone, 'line-color', palette.gone);
    this.map.setPaintProperty(LAYERS.goneStations, 'circle-color', palette.gone);
    this.map.setPaintProperty(LAYERS.transferCasing, 'line-color', palette.interchangeRing);
    this.applyFocus();
  }

  /**
   * Brings some lines forward and fades the rest, or shows every line alike.
   *
   * @param lineIds - The lines in focus; `null` for every line.
   */
  public focus(lineIds: LineId[] | null): void {
    this.focused = lineIds;
    this.applyFocus();
  }

  /**
   * Draws planned track bold, or as usual.
   *
   * @param bold - Whether it is bold.
   */
  public boldPlans(bold: boolean): void {
    this.plansBold = bold;
    const [atCity, atStreet] = PLANNED_WIDTHS[bold ? 'bold' : 'usual'];
    this.map.setPaintProperty(LAYERS.planned, 'line-width', byZoom(atCity, atStreet));
    this.map.setPaintProperty(LAYERS.planned, 'line-dasharray', bold ? BOLD_PLANNED_DASHES : PLANNED_DASHES);
    this.applyFocus();
  }

  /**
   * Shows the badges of the spell the step playing starts or ends as strongly as it says: as a paint
   * value, so its track's data is not sent again for it.
   *
   * @param shown - How strongly, 0..1.
   */
  public marks(shown: number): void {
    const rounded = toHundredth(shown);
    if (rounded === this.marksShown) return;
    this.marksShown = rounded;
    this.applyMarks();
  }

  /** Sets a spell's badges' opacity: by the lines in focus, and as the step playing shows its own. */
  private applyMarks(): void {
    for (const layer of PAUSE_BADGE_LAYERS) this.map.setPaintProperty(layer, 'icon-opacity', marksOpacity(this.focused, this.marksShown));
  }

  /** Sets each line layer's opacity, and the badges': full for the lines in focus, faded for the rest. */
  private applyFocus(): void {
    const opacities = [
      [LAYERS.gone, FULL_OPACITY[LAYERS.gone]],
      [LAYERS.paused, FULL_OPACITY[LAYERS.paused]],
      [LAYERS.glow, this.glowOpacity],
      [LAYERS.lines, FULL_OPACITY[LAYERS.lines]],
      [LAYERS.planned, FULL_OPACITY[this.plansBold ? LAYERS.lines : LAYERS.planned]],
      // A transfer's link belongs to no line: it fades whenever some lines are brought forward.
      [LAYERS.transferCasing, FULL_OPACITY[LAYERS.transferCasing]],
      [LAYERS.transferCore, FULL_OPACITY[LAYERS.transferCore]],
    ] as const;
    for (const [layer, full] of opacities) this.map.setPaintProperty(layer, 'line-opacity', focusedOpacity(this.focused, full));
    this.map.setPaintProperty(LAYERS.goneStations, 'circle-opacity', focusedOpacity(this.focused, GONE_OPACITY));
    this.applyMarks();
  }

  /**
   * Draws a snapshot of the network.
   *
   * @param snapshot - What is on the map.
   */
  public update(snapshot: NetworkSnapshot): void {
    this.setData(SOURCES.lines, snapshot.lines);
    this.setData(SOURCES.gone, snapshot.gone);
    this.setData(SOURCES.goneStations, snapshot.goneStations);
    this.setData(SOURCES.paused, snapshot.paused);
    this.setData(SOURCES.pauses, snapshot.pauses);
    this.setData(SOURCES.interchangePauses, snapshot.interchangePauses);
    this.setData(SOURCES.planned, snapshot.planned);
    this.setData(SOURCES.transfers, snapshot.transfers);
  }
}

/**
 * What the playing step draws: track growing or retracting, wider while new, with a glowing head at
 * each growing tip, and the transfers it links as it reaches them, drawn as the network's are.
 */
export class ActiveStepLayer extends MapLayer {
  /** What each source was sent last, as it starts empty: a source whose data is the same is not sent again, so MapLibre cuts none of its tiles. */
  private readonly sent = new Map<string, string>([SOURCES.active, SOURCES.growing, SOURCES.activeTransfers].map(source => [source, '[]']));
  /** The highlight's fade the layers were last set to, to a hundredth. */
  private fade = -1;

  public constructor(map: MapLibreMap) {
    super(map);
  }

  /** Adds the layers: the track drawn whole, the track growing and its heads, the links. */
  public install(): void {
    this.addSource(SOURCES.active);
    this.addSource(SOURCES.growing, { maxzoom: GROWING_SOURCE_MAX_ZOOM });
    this.addSource(SOURCES.activeTransfers);
    // Built track glows; a plan's is drawn as the network draws it, broken, with no glow.
    const built: FilterSpecification = ['all', ['==', ['geometry-type'], 'LineString'], ['!', ['get', 'planned']]];
    const planned: FilterSpecification = ['all', ['==', ['geometry-type'], 'LineString'], ['get', 'planned']];
    for (const [source, glow, line, plannedLine] of [
      [SOURCES.active, LAYERS.activeGlow, LAYERS.activeLines, LAYERS.activePlanned],
      [SOURCES.growing, LAYERS.growingGlow, LAYERS.growingLines, LAYERS.growingPlanned],
    ] as const) {
      this.map.addLayer({
        id: glow,
        type: 'line',
        source,
        filter: built,
        layout: LINE_LAYOUT,
        paint: { 'line-color': ['get', 'color'], 'line-width': highlightedWidth(6, 18), 'line-blur': byZoom(5, 14), 'line-offset': sideBySideOffset() },
      });
      this.map.addLayer({
        id: line,
        type: 'line',
        source,
        filter: built,
        layout: LINE_LAYOUT,
        paint: { 'line-color': ['get', 'color'], 'line-width': highlightedWidth(2.2, 5.5), 'line-offset': sideBySideOffset() },
      });
      this.map.addLayer({
        id: plannedLine,
        type: 'line',
        source,
        filter: planned,
        layout: { 'line-join': 'round' },
        // Its dashes are measured in its width: it stands out by its opacity, so they never change size.
        paint: {
          'line-color': ['get', 'color'],
          'line-width': byZoom(2.2, 5.5),
          'line-offset': sideBySideOffset(),
          'line-opacity': highlightedOpacity(FULL_OPACITY[LAYERS.planned]),
          'line-dasharray': PLANNED_DASHES,
        },
      });
    }
    const point: FilterSpecification = ['==', ['geometry-type'], 'Point'];
    this.map.addLayer({
      id: LAYERS.headGlow,
      type: 'circle',
      source: SOURCES.growing,
      filter: point,
      paint: { 'circle-color': ['get', 'color'], 'circle-radius': byZoom(8, 16), 'circle-blur': 1, 'circle-opacity': 0.9 },
    });
    this.map.addLayer({
      id: LAYERS.headCore,
      type: 'circle',
      source: SOURCES.growing,
      filter: point,
      paint: { 'circle-color': '#ffffff', 'circle-radius': byZoom(2, 4) },
    });
    this.map.addLayer({
      id: LAYERS.activeTransferCasing,
      type: 'line',
      source: SOURCES.activeTransfers,
      layout: LINE_LAYOUT,
      paint: { 'line-width': byZoom(5, 11) },
    });
    this.map.addLayer({
      id: LAYERS.activeTransferCore,
      type: 'line',
      source: SOURCES.activeTransfers,
      layout: LINE_LAYOUT,
      paint: { 'line-color': '#ffffff', 'line-width': byZoom(2.5, 6) },
    });
  }

  /**
   * Sets the glow's strength for the theme.
   *
   * @param palette - The theme's colours.
   */
  public applyPalette(palette: Palette): void {
    for (const glow of [LAYERS.activeGlow, LAYERS.growingGlow]) this.map.setPaintProperty(glow, 'line-opacity', palette.glowOpacity);
    this.map.setPaintProperty(LAYERS.activeTransferCasing, 'line-color', palette.interchangeRing);
  }

  /**
   * Draws this frame of the playing step: each source sent only when what it holds changed, so MapLibre
   * re-cuts no tiles for the rest, nor between steps. Each frame the growing piece and its head move,
   * a few metres sent; the track drawn whole only when a segment is done; the highlight's fade a paint value.
   *
   * @param drawing - What the step draws now.
   */
  public update(drawing: StepDrawing): void {
    const fade = toHundredth(drawing.highlight);
    if (fade !== this.fade) {
      this.fade = fade;
      for (const [glow, line] of [
        [LAYERS.activeGlow, LAYERS.activeLines],
        [LAYERS.growingGlow, LAYERS.growingLines],
      ] as const)
        this.setWidths(glow, line, fade);
      for (const planned of [LAYERS.activePlanned, LAYERS.growingPlanned])
        this.map.setPaintProperty(planned, 'line-opacity', highlightedOpacity(FULL_OPACITY[LAYERS.planned], fade));
    }
    const growing = { type: 'FeatureCollection', features: [...drawing.growing.features, ...drawing.heads.features] };
    for (const [source, data] of [
      [SOURCES.active, drawing.lines],
      [SOURCES.growing, growing],
      [SOURCES.activeTransfers, drawing.links],
    ] as const) {
      const key = JSON.stringify(data.features);
      if (this.sent.get(source) === key) continue;
      this.sent.set(source, key);
      this.setData(source, data);
    }
  }

  /**
   * Sets how wide new track stands out, on a glow layer and its line layer.
   *
   * @param glow - The glow layer.
   * @param line - The line layer.
   * @param fade - How much of the highlight is left, 0..1.
   */
  private setWidths(glow: string, line: string, fade: number): void {
    this.map.setPaintProperty(glow, 'line-width', highlightedWidth(6, 18, fade));
    this.map.setPaintProperty(line, 'line-width', highlightedWidth(2.2, 5.5, fade));
  }
}
