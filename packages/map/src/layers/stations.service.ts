import type { Names } from '@raillineage/engine/facts.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { ExpressionSpecification, Map as MapLibreMap, PointLike, SymbolLayerSpecification } from 'maplibre-gl';
import type { ShownAt } from '../playback/position.types';
import { cardImage } from './card.utils';
import {
  BACKDROP_STATION_OPACITY,
  HOLLOW_FILL,
  LABEL_MIN_ZOOM,
  LAYERS,
  NAME_SIDES,
  OUT_OF_SERVICE_NAME_DIM,
  PAUSE_IMAGES,
  SOURCES,
  CARD_IMAGE,
} from './ids.constants';
import { goneLabel, goneLabelFeatures, othersOf, stationCardLabel, stationLabel } from './label.utils';
import { MapLayer } from './layer.service';
import { pauseBarsImage } from './pauses.utils';
import type { PointFeature, PulseLook, PulseProperties, StationLines, StationLook, StationProperties } from './snapshot.types';
import { emptyCollection, pointFeature } from './snapshot.utils';
import type { StationFrame } from './stations.types';
import { popInAt, ringAt } from './stations.utils';
import { byZoom } from './style.utils';
import type { Palette } from './theme.types';

/**
 * Some values as text: two alike, to a hundredth (finer than an eye sees in a frame), have the same.
 *
 * @param values - The values: a feature's properties, or its look.
 * @returns The key.
 */
const keyOf = (values: object): string =>
  Object.values(values)
    .map(value => (typeof value === 'number' ? value.toFixed(2) : String(value)))
    .join('|');

/**
 * A feature-state value, as the layers read it: what the look says, or, before it is set, as if settled.
 *
 * @param name - The look's field.
 * @param unset - Its value before it is set: settled, as most are at 1.
 * @returns The expression.
 */
const lookOf = (name: string, unset = 1): ExpressionSpecification => ['coalesce', ['feature-state', name], unset];

/** A station changing of its own in the step playing, closing, back or renamed: its card says what it does, in place of its label. */
const CARDED: ExpressionSpecification = ['!=', ['get', 'change'], ''];

/** Labels the step playing marks, new, renamed or closing with their line, at any zoom; those opening or closing of their own have cards. */
const MARKED: ExpressionSpecification = ['all', ['any', ['get', 'highlighted'], ['get', 'closing']], ['!', CARDED]];

/** The layers naming stations: their labels, those the step playing marks, and the cards of those changing of their own. */
const NAMING_LAYERS = [LAYERS.goneLabels, LAYERS.labels, LAYERS.newLabels, LAYERS.stationCards] as const;

/**
 * Station dots, their labels, the pulse ring around new stations, the card a station changing of its
 * own stands under, saying what it does, and the ring around the selected station. How each looks is
 * the frame's: a station the step playing brought onto the map popping in, and a ring expanding or
 * closing in, by how long since the step got there in the play's time (`popInAt`, `ringAt`), so a frame
 * at a time is the same however the play got there, and a paused one holds still.
 */
export class StationLayer extends MapLayer {
  /** Where each station is. */
  private readonly coordOf: (station: StationId) => LngLat;
  /** A station's names as its label shows them, the one leading first: at the moment shown, or at another. */
  private readonly namesOf: (station: StationId, at?: ShownAt) => Names;
  /** Sorts line ids into side-by-side order: a dot takes its first line's colour. */
  private readonly compareLines: (first: LineId, second: LineId) => number;
  /** The stations it drew last, which a point on screen is found among. */
  private drawn: ReadonlySet<StationId> = new Set();
  /**
   * What the dots and rings sent last were, and how each looked: a frame whose dots are the same sends
   * MapLibre no data, which would have it cut their tiles and place every label again; one that only
   * moves their look (a pop-in, a fade, a ring growing) sets their feature state.
   */
  private sent = { stations: '', pulses: '', gone: '', looks: new Map<string, string>() };

  public constructor(
    map: MapLibreMap,
    coordOf: (station: StationId) => LngLat,
    namesOf: (station: StationId, at?: ShownAt) => Names,
    compareLines: (first: LineId, second: LineId) => number,
  ) {
    super(map);
    this.coordOf = coordOf;
    this.namesOf = namesOf;
    this.compareLines = compareLines;
  }

  /**
   * Adds pulse, selection, dot and label layers.
   *
   * @param font - A font stack the basemap's glyph server has.
   */
  public install(font: string[]): void {
    this.addSource(SOURCES.pulses, { promoteId: 'id' });
    this.addSource(SOURCES.selection);
    this.addSource(SOURCES.stations, { promoteId: 'id' });
    this.addSource(SOURCES.goneLabels);
    this.map.addLayer({
      id: LAYERS.pulses,
      type: 'circle',
      source: SOURCES.pulses,
      paint: {
        'circle-color': 'rgba(0,0,0,0)',
        'circle-stroke-color': ['get', 'color'],
        'circle-stroke-width': 2.5,
        'circle-radius': byZoom(['*', lookOf('radius'), 4], ['*', lookOf('radius'), 9]),
        'circle-stroke-opacity': lookOf('opacity'),
      },
    });
    this.map.addLayer({
      id: LAYERS.selection,
      type: 'circle',
      source: SOURCES.selection,
      paint: { 'circle-color': 'rgba(0,0,0,0)', 'circle-stroke-width': 3, 'circle-radius': byZoom(8, 15) },
    });
    this.map.addLayer({
      id: LAYERS.stations,
      type: 'circle',
      source: SOURCES.stations,
      paint: {
        'circle-radius': byZoom(
          ['*', lookOf('scale'), ['case', ['get', 'interchange'], 3.6, 2.4]],
          ['*', lookOf('scale'), ['case', ['get', 'interchange'], 9, 6]],
        ),
        'circle-color': '#ffffff',
        'circle-stroke-width': byZoom(1.2, 2.5),
      },
    });
    // Out of service for a spell: the bars of its line's pause (‖) in its emptied ring, as its fill goes;
    // from where names show, as farther out the ring is too small to hold them apart.
    this.addImage(PAUSE_IMAGES.bars, pauseBarsImage);
    this.map.addLayer({
      id: LAYERS.stationPauses,
      type: 'symbol',
      source: SOURCES.stations,
      minzoom: LABEL_MIN_ZOOM,
      layout: {
        'icon-image': PAUSE_IMAGES.bars,
        'icon-size': byZoom(['case', ['get', 'interchange'], 0.75, 0.5], ['case', ['get', 'interchange'], 1.6, 1.1]),
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
      paint: { 'icon-color': ['get', 'color'] },
    });
    // One look for every station's name, the step's or not: when a step ends, a name it showed becomes
    // the station's label as it is, never a smaller one. The step's are placed first and take no room,
    // so they sit right of their dots; a label crowded there moves to a free side (`NAME_SIDES`).
    const label: SymbolLayerSpecification['layout'] = {
      'text-field': ['get', 'name'],
      'text-font': font,
      'text-size': byZoom(11, 14),
      'text-variable-anchor': NAME_SIDES,
      'text-radial-offset': 0.9,
    };
    // Gone for good: named in grey, smaller, by its grey dot; placed after every other name, so it gives way.
    this.map.addLayer({
      id: LAYERS.goneLabels,
      type: 'symbol',
      source: SOURCES.goneLabels,
      minzoom: LABEL_MIN_ZOOM,
      layout: { ...label, 'text-size': byZoom(10, 12), 'text-radial-offset': 0.6 },
      paint: { 'text-halo-width': 1.5 },
    });
    this.map.addLayer({
      id: LAYERS.labels,
      type: 'symbol',
      source: SOURCES.stations,
      minzoom: LABEL_MIN_ZOOM,
      filter: ['!', ['any', ['get', 'highlighted'], ['get', 'closing'], CARDED]],
      layout: label,
      paint: { 'text-halo-width': 1.5 },
    });
    this.map.addLayer({
      id: LAYERS.newLabels,
      type: 'symbol',
      source: SOURCES.stations,
      filter: MARKED,
      layout: { ...label, 'text-allow-overlap': true, 'text-ignore-placement': true },
      paint: { 'text-halo-width': 1.5 },
    });
    // A station's card: its text on a box that fits it, over every other label; a renamed station's
    // centred, its arrow between its names. The box stands clear of the dot and its selection ring (15 px
    // and its stroke at street zoom, as the text is 19, on one curve), its text 2 ems out; a name of up
    // to some 30 letters on one line, a longer one wrapped.
    this.addImage(CARD_IMAGE.id, cardImage);
    this.map.addLayer({
      id: LAYERS.stationCards,
      type: 'symbol',
      source: SOURCES.stations,
      filter: CARDED,
      layout: {
        ...label,
        'text-size': byZoom(15, 19),
        'text-radial-offset': 2,
        'text-max-width': 20,
        'text-justify': ['case', ['==', ['get', 'changeKind'], 'rename'], 'center', 'left'],
        'text-line-height': 1.3,
        'text-allow-overlap': true,
        'text-ignore-placement': true,
        'icon-image': CARD_IMAGE.id,
        'icon-text-fit': 'both',
        'icon-text-fit-padding': [8, 14, 8, 14],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
    this.fade(false);
  }

  /**
   * Fades the stations to a backdrop behind a route, their names gone; or brings them back.
   *
   * @param faded - Whether they are a backdrop.
   */
  public fade(faded: boolean): void {
    // Each frame's own opacities, times the backdrop's.
    const dots = faded ? BACKDROP_STATION_OPACITY : 1;
    // A planned station is a ring: its fill all but gone; one out of service for a spell empties as far.
    const fill: ExpressionSpecification = ['case', ['get', 'planned'], HOLLOW_FILL, ['-', 1, ['*', 1 - HOLLOW_FILL, lookOf('out', 0)]]];
    this.map.setPaintProperty(LAYERS.stations, 'circle-opacity', ['*', dots, lookOf('opacity'), fill]);
    this.map.setPaintProperty(LAYERS.stations, 'circle-stroke-opacity', ['*', dots, lookOf('opacity')]);
    this.map.setPaintProperty(LAYERS.stationPauses, 'icon-opacity', ['*', dots, lookOf('opacity'), lookOf('out', 0)]);
    const names = faded ? 0 : 1;
    this.map.setPaintProperty(LAYERS.goneLabels, 'text-opacity', names);
    this.map.setPaintProperty(LAYERS.labels, 'text-opacity', ['*', names, lookOf('labelOpacity')]);
    // A name the step shows stays, close in, as the label it becomes when the step ends; farther out,
    // where no label shows, it goes with the step.
    this.map.setPaintProperty(LAYERS.newLabels, 'text-opacity', [
      'step',
      ['zoom'],
      ['*', names, lookOf('markOpacity')],
      LABEL_MIN_ZOOM,
      ['*', names, lookOf('labelOpacity')],
    ]);
    this.map.setPaintProperty(LAYERS.stationCards, 'text-opacity', ['*', names, lookOf('markOpacity')]);
    this.map.setPaintProperty(LAYERS.stationCards, 'icon-opacity', ['*', faded ? 0 : 0.92, lookOf('markOpacity')]);
  }

  /**
   * Names the stations on the map, or leaves only their dots; new stations' names too.
   *
   * @param shown - Whether to name them.
   */
  public showLabels(shown: boolean): void {
    for (const layer of NAMING_LAYERS) this.map.setLayoutProperty(layer, 'visibility', shown ? 'visible' : 'none');
  }

  /**
   * Recolours rings and labels for the theme.
   *
   * @param palette - The theme's colours.
   */
  public applyPalette(palette: Palette): void {
    // An interchange is a white dot ringed dark; a planned one, all but hollow, keeps only its ring, so it is ringed as its name is written: clear on the map.
    this.map.setPaintProperty(LAYERS.stations, 'circle-stroke-color', [
      'case',
      ['all', ['get', 'interchange'], ['get', 'planned']],
      palette.label,
      ['get', 'interchange'],
      palette.interchangeRing,
      ['get', 'color'],
    ]);
    this.map.setPaintProperty(LAYERS.selection, 'circle-stroke-color', palette.label);
    for (const layer of [LAYERS.labels, LAYERS.newLabels, LAYERS.goneLabels]) {
      const gone = layer === LAYERS.goneLabels;
      this.map.setPaintProperty(layer, 'text-color', gone ? palette.gone : palette.label);
      this.map.setPaintProperty(layer, 'text-halo-color', palette.labelHalo);
      this.map.setLayoutProperty(layer, 'text-field', gone ? goneLabel(this.map, palette) : stationLabel(this.map, palette));
    }
    // The card stands on a box in the labels' halo colour, its text in theirs.
    this.map.setPaintProperty(LAYERS.stationCards, 'text-color', palette.label);
    this.map.setPaintProperty(LAYERS.stationCards, 'icon-color', palette.labelHalo);
    this.map.setLayoutProperty(LAYERS.stationCards, 'text-field', stationCardLabel(this.map, palette));
  }

  /**
   * Draws this frame's stations and pulses.
   *
   * @param frame - The frame.
   */
  public update(frame: StationFrame): void {
    const stations = this.stationFeatures(frame);
    const pulses = this.pulseFeatures(frame);
    this.drawn = new Set(stations.map(({ feature }) => feature.properties.id));
    const gone = goneLabelFeatures(frame.gone, frame.statuses, this.namesOf, this.coordOf);
    const sent = {
      stations: stations.map(({ feature }) => keyOf(feature.properties)).join('\n'),
      pulses: pulses.map(({ feature }) => keyOf(feature.properties)).join('\n'),
      gone: gone.map(feature => keyOf(feature.properties)).join('\n'),
      looks: new Map<string, string>(),
    };
    if (sent.gone !== this.sent.gone) this.setData(SOURCES.goneLabels, { type: 'FeatureCollection', features: gone });
    if (sent.stations !== this.sent.stations) this.setData(SOURCES.stations, { type: 'FeatureCollection', features: stations.map(({ feature }) => feature) });
    if (sent.pulses !== this.sent.pulses) this.setData(SOURCES.pulses, { type: 'FeatureCollection', features: pulses.map(({ feature }) => feature) });
    for (const [source, drawn] of [
      [SOURCES.stations, stations],
      [SOURCES.pulses, pulses],
    ] as const) {
      for (const { feature, look } of drawn) {
        const key = `${source}|${feature.properties.id}`;
        const looks = keyOf(look);
        sent.looks.set(key, looks);
        if (this.sent.looks.get(key) !== looks) this.setState(source, feature.properties.id, look);
      }
    }
    this.sent = sent;
  }

  /**
   * Rings a station, or clears the ring.
   *
   * @param station - The station id, or `null`.
   */
  public select(station: StationId | null): void {
    this.setData(SOURCES.selection, station ? { type: 'FeatureCollection', features: [pointFeature(this.coordOf(station), {})] } : emptyCollection());
  }

  /**
   * The station drawn at a point on screen.
   *
   * @param point - Pixel coordinates on the map.
   * @returns The station id, or `null`.
   */
  public stationAt(point: PointLike): StationId | null {
    const [hit] = this.map.queryRenderedFeatures(point, { layers: [LAYERS.stations] });
    const id: unknown = hit?.properties.id;
    // One of the dots this layer drew, by the id it gave it: MapLibre hands its properties back untyped.
    for (const station of this.drawn) if (station === id) return station;
    return null;
  }

  /**
   * Builds the dots, and how each looks: one the step playing brought onto the map popping in.
   *
   * @param frame - The frame.
   * @returns Each station's feature and look.
   */
  private stationFeatures(frame: StationFrame): { feature: PointFeature<StationProperties>; look: StationLook }[] {
    const features: { feature: PointFeature<StationProperties>; look: StationLook }[] = [];
    for (const [station, lines] of frame.stations) {
      if (lines.size === 0) continue;
      const highlighted = frame.highlighted.has(station);
      const closing = frame.fading.has(station);
      const suspending = frame.suspending.has(station);
      const change = frame.changed.get(station);
      const popIn = popInAt(frame.appearing.has(station) ? frame.since.get(station) : undefined);
      const opacity = popIn.opacity * (frame.fading.get(station) ?? 1);
      const out = frame.outOfService.get(station) ?? 0;
      const names = this.namesOf(station);
      const former = change?.kind === 'rename' ? this.namesOf(station, change.formerAt) : null;
      features.push({
        feature: pointFeature(this.coordOf(station), {
          id: station,
          name: names.name,
          others: othersOf(names),
          interchange: frame.interchanges.has(station),
          color: this.colorOf(lines),
          highlighted,
          change: frame.cards.get(station) ?? '',
          changeKind: change?.kind ?? '',
          formerName: former?.name ?? '',
          formerOthers: former ? othersOf(former) : '',
          closing: closing || suspending,
          planned: frame.planned.has(station),
          status: frame.statuses.get(station) ?? '',
        }),
        look: {
          scale: popIn.scale,
          opacity,
          out,
          ...this.namesLookOf(frame, opacity * (1 - OUT_OF_SERVICE_NAME_DIM * out), highlighted || suspending || change !== undefined, closing),
        },
      });
    }
    return features;
  }

  /**
   * The colour a station's dot takes: its first line's in side-by-side order.
   *
   * @param lines - The lines serving it, and their colours.
   * @returns The colour; white for none.
   */
  private colorOf(lines: StationLines): string {
    let first: LineId | null = null;
    for (const line of lines.keys()) if (first === null || this.compareLines(line, first) < 0) first = line;
    return (first === null ? undefined : lines.get(first)) ?? '#ffffff';
  }

  /**
   * How clearly a station's name shows: as its dot, where it stays named; but where only the step
   * names it, zoomed out or on its card, fading as the step ends. A closing station's stays while its
   * dot goes, then goes with its step, wherever it is named.
   *
   * @param frame - The frame.
   * @param opacity - Its dot's, dimmed as far as it is out of service.
   * @param marked - The step playing marks it: new, or changing of its own, its card up.
   * @param closing - It closes in the step playing.
   * @returns Its names' opacities.
   */
  private namesLookOf(frame: StationFrame, opacity: number, marked: boolean, closing: boolean): Pick<StationLook, 'labelOpacity' | 'markOpacity'> {
    if (closing) return { labelOpacity: frame.newLabelOpacity, markOpacity: frame.newLabelOpacity };
    return { labelOpacity: opacity, markOpacity: marked ? opacity * frame.newLabelOpacity : opacity };
  }

  /**
   * Builds the rings the step playing has running: a new or renamed station's expands and fades once; a
   * closing station's, or one going out of service, closes in on it, the other way.
   *
   * @param frame - The frame.
   * @returns Each ring's feature and look.
   */
  private pulseFeatures(frame: StationFrame): { feature: PointFeature<PulseProperties>; look: PulseLook }[] {
    return [
      ...this.ringsOf(frame, 'pulse', frame.highlighted, false),
      ...this.ringsOf(frame, 'closing', new Set([...frame.fading.keys(), ...frame.suspending]), true),
    ];
  }

  /**
   * The rings of one kind running this frame, each as long since the step got to its station.
   *
   * @param frame - The frame.
   * @param kind - Which rings: a station's two kinds are two features.
   * @param stations - The stations ringed.
   * @param closing - They close in.
   * @returns Each ring's feature and look.
   */
  private ringsOf(
    frame: StationFrame,
    kind: string,
    stations: Iterable<StationId>,
    closing: boolean,
  ): { feature: PointFeature<PulseProperties>; look: PulseLook }[] {
    const features: { feature: PointFeature<PulseProperties>; look: PulseLook }[] = [];
    for (const station of stations) {
      const since = frame.since.get(station);
      const look = since === undefined ? null : ringAt(since, closing);
      const lines = frame.stations.get(station);
      const color = lines ? [...lines.values()][0] : undefined;
      if (look && color) features.push({ feature: pointFeature(this.coordOf(station), { id: `${kind}|${station}`, color }), look });
    }
    return features;
  }
}
