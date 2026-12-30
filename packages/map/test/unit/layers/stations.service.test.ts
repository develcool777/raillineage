import { expression, latest } from '@maplibre/maplibre-gl-style-spec';
import type { StationId } from '@raillineage/parser/network.types';
import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import {
  CARD_IMAGE,
  HOLLOW_FILL,
  LABEL_MIN_ZOOM,
  LAYERS,
  NAME_SIDES,
  OUT_OF_SERVICE_NAME_DIM,
  POP_IN_SECONDS,
  PULSE_GROWTH,
  PULSE_SECONDS,
  SOURCES,
} from '../../../src/layers/ids.constants';
import type { GoneLabelProperties, PointFeature, PulseLook, PulseProperties, StationLook, StationProperties } from '../../../src/layers/snapshot.types';
import { StationLayer } from '../../../src/layers/stations.service';
import type { StationFrame } from '../../../src/layers/stations.types';
import { CITY_ZOOM, STREET_ZOOM } from '../../../src/layers/style.constants';
import { PALETTES } from '../../../src/layers/theme.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { labelSections, mapColor, sectionLooks } from '../../support/label.utils';

/** Line order: alphabetical, so a dot takes the colour of its alphabetically first line. */
const compareLines = (first: string, second: string) => first.localeCompare(second);

const installed = () => {
  const fake = fakeMap();
  const layer = new StationLayer(
    fake.map,
    station => [station.length, 0],
    // A station named in another language too: the one whose id is "bb"; each called "Old" before a moment asked for.
    (station, moment) => ({ name: `${moment ? 'Old ' : ''}${station.toUpperCase()}`, otherNames: station === 'bb' ? ['Бб', 'Bé'] : [] }),
    compareLines,
  );
  layer.install(['Font']);
  layer.applyPalette(PALETTES.light);
  return { fake, layer };
};

const frameOf = (overrides: Partial<StationFrame>): StationFrame => ({
  stations: new Map(),
  interchanges: new Set(),
  planned: new Set(),
  highlighted: new Set(),
  appearing: new Set(),
  since: new Map(),
  fading: new Map(),
  outOfService: new Map(),
  suspending: new Set(),
  statuses: new Map(),
  gone: [],
  changed: new Map(),
  cards: new Map(),
  newLabelOpacity: 1,
  ...overrides,
});

/**
 * Seconds at 1× since the step got to a station, as a frame gives it (`StationFrame.since`).
 *
 * @param seconds - How long.
 * @param stations - The stations, each got to that long ago: "a" unless told.
 * @returns The map.
 */
const sinceOf = (seconds: number, stations: string[] = ['a']): Map<StationId, number> => new Map(stations.map(station => [stationId(station), seconds]));

/**
 * The features a source holds, each with how it looks: its properties and its feature state, as MapLibre draws it.
 *
 * @param fake - The stand-in map.
 * @param source - The source.
 * @returns The features.
 */
const drawnIn = <Properties extends { id: string }, Look>(fake: ReturnType<typeof fakeMap>, source: string): PointFeature<Properties & Look>[] =>
  fake.featuresIn<PointFeature<Properties>>(source).map(feature => ({
    ...feature,
    properties: { ...feature.properties, ...(fake.states.get(`${source}|${feature.properties.id}`) as Look) },
  }));
const dots = (fake: ReturnType<typeof fakeMap>) => drawnIn<StationProperties, StationLook>(fake, SOURCES.stations);
const pulses = (fake: ReturnType<typeof fakeMap>) => drawnIn<PulseProperties, PulseLook>(fake, SOURCES.pulses);

/**
 * How clearly a layer writes a station's name, as MapLibre reads its `text-opacity`: at a zoom, by the station's look.
 *
 * @param fake - The stand-in map, its layers installed.
 * @param layer - The layer.
 * @param zoom - The map's zoom.
 * @param look - The station's feature state.
 * @returns The opacity.
 */
const nameOpacityIn = (fake: ReturnType<typeof fakeMap>, layer: string, zoom: number, look: Partial<StationLook>): number => {
  // The spec's JSON is typed loosely.
  const parsed = expression.createPropertyExpression(
    fake.layers.get(layer)?.paint['text-opacity'],
    'text-opacity',
    latest.paint_symbol['text-opacity'] as never,
  );
  if (parsed.result !== 'success') throw new Error('the opacity is not an expression MapLibre reads');
  return parsed.value.evaluate({ zoom }, { type: 1, properties: {} } as never, look) as number;
};

/**
 * A station's label, as MapLibre writes it.
 *
 * @param fake - The stand-in map, its layers installed.
 * @param properties - The station's properties, over a plain one named "A".
 * @returns The label's sections.
 */
const labelIn = (fake: ReturnType<typeof fakeMap>, properties: Partial<StationProperties>, layer: string = LAYERS.newLabels) =>
  labelSections(fake.layers.get(layer)?.layout['text-field'], {
    name: 'A',
    others: '',
    change: '',
    changeKind: '',
    formerName: '',
    formerOthers: '',
    closing: false,
    highlighted: false,
    planned: false,
    status: '',
    ...properties,
  });

describe('StationLayer', () => {
  test('draws each station with a line: named, coloured by its first line, an interchange where the frame says it is one, whatever its lines', () => {
    const { fake, layer } = installed();
    const stations = new Map([
      [stationId('a'), new Map([[lineId('red'), '#f00']])],
      [
        stationId('bb'),
        new Map([
          [lineId('red'), '#f00'],
          [lineId('blue'), '#00f'],
        ]),
      ],
      [stationId('ccc'), new Map([[lineId('red'), '#f00']])],
      [stationId('dddd'), new Map([[lineId('red'), '#f00']])],
      [stationId('gone'), new Map()],
    ]);
    layer.update(frameOf({ stations, interchanges: new Set([stationId('bb'), stationId('ccc')]), planned: new Set([stationId('a')]) }));
    expect(
      dots(fake).map(dot => [
        dot.properties.id,
        dot.properties.name,
        dot.properties.others,
        dot.properties.color,
        dot.properties.interchange,
        dot.properties.planned,
      ]),
    ).toEqual([
      [stationId('a'), 'A', '', '#f00', false, true],
      [stationId('bb'), 'BB', 'Бб\nBé', '#00f', true, false],
      [stationId('ccc'), 'CCC', '', '#f00', true, false],
      [stationId('dddd'), 'DDDD', '', '#f00', false, false],
    ]);
    expect(dots(fake)[1]?.geometry.coordinates).toEqual([2, 0]);
    // On the map before the step: whole, nothing popping in.
    expect(dots(fake).every(dot => dot.properties.scale === 1 && dot.properties.opacity === 1)).toBe(true);
  });

  test('pops a station the step brings onto the map in, as long since the step got there; one on the map before stands whole', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    const appearing = new Set([stationId('a')]);
    layer.update(frameOf({ stations, appearing, since: sinceOf(0) }));
    expect(dots(fake)[0]?.properties.scale).toBeCloseTo(0);
    expect(dots(fake)[0]?.properties.opacity).toBe(0);
    layer.update(frameOf({ stations, appearing, since: sinceOf(POP_IN_SECONDS / 2) }));
    const halfway = dots(fake)[0]?.properties;
    expect(halfway?.scale).toBeGreaterThan(1);
    layer.update(frameOf({ stations, appearing, since: sinceOf(POP_IN_SECONDS) }));
    expect(dots(fake)[0]?.properties).toMatchObject({ scale: 1, opacity: 1 });
    // Its time's look, however the play got there: back half-way, as it was half-way; before the step gets there, not yet in.
    layer.update(frameOf({ stations, appearing, since: sinceOf(POP_IN_SECONDS / 2) }));
    expect(dots(fake)[0]?.properties).toEqual(halfway);
    layer.update(frameOf({ stations, appearing, since: sinceOf(-0.1) }));
    expect(dots(fake)[0]?.properties).toMatchObject({ scale: expect.closeTo(0), opacity: 0 });
    layer.update(frameOf({ stations, since: sinceOf(0) }));
    expect(dots(fake)[0]?.properties).toMatchObject({ scale: 1, opacity: 1 });
  });

  test("rings a step's new station once, as long since the step got there, and fades its label with the step", () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    const highlighted = new Set([stationId('a')]);
    const frameAt = (seconds: number) => frameOf({ stations, highlighted, appearing: highlighted, since: sinceOf(seconds), newLabelOpacity: 0.5 });
    layer.update(frameAt(0));
    expect(dots(fake)[0]?.properties).toMatchObject({ highlighted: true, labelOpacity: 0, markOpacity: 0 });
    expect(pulses(fake)).toHaveLength(1);
    layer.update(frameAt(PULSE_SECONDS / 2));
    expect(pulses(fake)[0]?.properties).toMatchObject({ color: '#f00', opacity: expect.closeTo(0.5), radius: expect.closeTo(1 + PULSE_GROWTH / 2) });
    // Where it stays named once the step ends, as its dot; where only the step names it, fading with the step.
    expect(dots(fake)[0]?.properties).toMatchObject({ labelOpacity: 1, markOpacity: 0.5 });
    // Run out, it is gone; back half-way, the ring is as it was; before the step gets there, none.
    layer.update(frameAt(PULSE_SECONDS));
    expect(pulses(fake)).toEqual([]);
    layer.update(frameAt(PULSE_SECONDS / 2));
    expect(pulses(fake)[0]?.properties).toMatchObject({ opacity: expect.closeTo(0.5) });
    layer.update(frameAt(-0.1));
    expect(pulses(fake)).toEqual([]);
  });

  test('rings only what its frame has the step ringing: none once the step is over, whatever rang before', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations, highlighted: new Set([stationId('a')]), since: sinceOf(0.2) }));
    expect(pulses(fake)).toHaveLength(1);
    layer.update(frameOf({ stations, since: sinceOf(0.3) }));
    expect(pulses(fake)).toEqual([]);
  });

  test('fades a closing station as far as its step has it, and takes it off once gone', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations }));
    layer.update(frameOf({ stations, fading: new Map([[stationId('a'), 0.25]]) }));
    expect(dots(fake)[0]?.properties.opacity).toBe(0.25);
    layer.update(frameOf({}));
    expect(dots(fake)).toEqual([]);
  });

  test('keeps a station out of service for a spell: its dot emptying to a ring, a ring closing in as it goes, its names dimmed but up', () => {
    const { fake, layer } = installed();
    layer.fade(false);
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations }));
    const going = { stations, outOfService: new Map([[stationId('a'), 0.5]]), suspending: new Set([stationId('a')]), since: sinceOf(0), newLabelOpacity: 0.5 };
    layer.update(frameOf(going));
    // Its ring closes in on it as it goes.
    expect(pulses(fake).map(pulse => pulse.properties)).toMatchObject([{ id: 'closing|a', radius: 1 + PULSE_GROWTH, opacity: 1 }]);
    expect(dots(fake)[0]?.properties).toMatchObject({ closing: true, opacity: 1, out: 0.5 });
    // Its name stays, dimmed as far as it is out of service; zoomed out, it goes with the step.
    expect(dots(fake)[0]?.properties.labelOpacity).toBeCloseTo(1 - OUT_OF_SERVICE_NAME_DIM / 2);
    expect(dots(fake)[0]?.properties.markOpacity).toBeCloseTo((1 - OUT_OF_SERVICE_NAME_DIM / 2) / 2);
    // Out of service, the step over: a ring, as a planned station is, its name dimmed for good.
    layer.update(frameOf({ stations, outOfService: new Map([[stationId('a'), 1]]) }));
    const [out] = dots(fake);
    expect(out?.properties).toMatchObject({ closing: false, out: 1, labelOpacity: 1 - OUT_OF_SERVICE_NAME_DIM });
    const fill = expression.createPropertyExpression(
      fake.layers.get(LAYERS.stations)?.paint['circle-opacity'],
      'circle-opacity',
      latest.paint_circle['circle-opacity'] as never,
    );
    if (fill.result !== 'success') throw new Error('the fill is not an expression MapLibre reads');
    const fillOf = (planned: boolean, look: Partial<StationLook>) =>
      fill.value.evaluate({ zoom: 12 }, { type: 1, properties: { planned } } as never, look) as number;
    expect(fillOf(false, { opacity: 1, out: 1 })).toBeCloseTo(HOLLOW_FILL);
    // A planned station is hollow as it is; one in service, or with no look yet, is filled.
    expect([fillOf(true, { opacity: 1, out: 0 }), fillOf(false, { opacity: 1, out: 0 }), fillOf(false, {})]).toEqual([HOLLOW_FILL, 1, 1]);
    // Its line's pause (‖) stands in the ring in its colour, as far as it is out of service; in service, or with no look yet, none.
    const bars = expression.createPropertyExpression(
      fake.layers.get(LAYERS.stationPauses)?.paint['icon-opacity'],
      'icon-opacity',
      latest.paint_symbol['icon-opacity'] as never,
    );
    if (bars.result !== 'success') throw new Error('the bars are not an expression MapLibre reads');
    const barsOf = (look: Partial<StationLook>) => bars.value.evaluate({ zoom: 12 }, { type: 1, properties: {} } as never, look) as number;
    expect([barsOf({ opacity: 1, out: 1 }), barsOf({ opacity: 1, out: 0.5 }), barsOf({ opacity: 1, out: 0 }), barsOf({})]).toEqual([1, 0.5, 0, 0]);
    expect([fake.layers.get(LAYERS.stationPauses)?.paint['icon-color'], fake.layers.get(LAYERS.stationPauses)?.minzoom]).toEqual([
      ['get', 'color'],
      LABEL_MIN_ZOOM,
    ]);
  });

  test("cards a station changing of its own with what it does, and labels a line's closing station closed, its name up while its dot goes and a ring closing in", () => {
    const { fake, layer } = installed();
    const stations = new Map([
      [stationId('a'), new Map([[lineId('red'), '#f00']])],
      [stationId('bb'), new Map([[lineId('red'), '#f00']])],
      [stationId('ccc'), new Map([[lineId('red'), '#f00']])],
    ]);
    layer.update(frameOf({ stations }));
    const step = {
      stations,
      highlighted: new Set([stationId('a')]),
      changed: new Map([
        [stationId('a'), { kind: 'rename' as const, station: stationId('a'), formerAt: { cursor: 0, time: 0 } }],
        // Closing on one line, another still calling: its dot stays, its card says it closes.
        [stationId('ccc'), { kind: 'stationClose' as const, station: stationId('ccc') }],
      ]),
      cards: new Map([
        [stationId('a'), 'renamed'],
        [stationId('ccc'), 'closes'],
      ]),
      fading: new Map([[stationId('bb'), 0]]),
      since: sinceOf(PULSE_SECONDS / 4, ['a', 'bb', 'ccc']),
      newLabelOpacity: 0.5,
    };
    layer.update(frameOf(step));
    const [renamed, closing, closingHere] = dots(fake);
    expect(renamed?.properties).toMatchObject({
      change: 'renamed',
      changeKind: 'rename',
      formerName: 'Old A',
      closing: false,
      highlighted: true,
    });
    expect(closing?.properties).toMatchObject({ change: '', changeKind: '', formerName: '', closing: true, opacity: 0, labelOpacity: 0.5, markOpacity: 0.5 });
    // Its card fades as the step ends, as a new station's label does.
    expect(closingHere?.properties).toMatchObject({
      change: 'closes',
      changeKind: 'stationClose',
      formerName: '',
      closing: false,
      opacity: 1,
      labelOpacity: 1,
      markOpacity: 0.5,
    });
    // The new station's ring grows; the closing one's shrinks.
    const radii = pulses(fake).map(pulse => pulse.properties.radius);
    expect(radii).toHaveLength(2);
    expect(radii[0]).toBeLessThan(radii[1]!);
    // Named at any zoom, the rest only when close: those changing of their own, the renamed one too, by their
    // cards; the closing one by its label.
    const carded = ['!=', ['get', 'change'], ''];
    expect(fake.layers.get(LAYERS.stationCards)?.filter).toEqual(carded);
    expect(fake.layers.get(LAYERS.newLabels)?.filter).toEqual(['all', ['any', ['get', 'highlighted'], ['get', 'closing']], ['!', carded]]);
    expect(fake.layers.get(LAYERS.labels)?.filter).toEqual(['!', ['any', ['get', 'highlighted'], ['get', 'closing'], carded]]);
  });

  test("writes a station's card: what it does, in its kind's colour; its name large, and its own language's under it", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new StationLayer(
      fake.map,
      () => [0, 0],
      station => ({ name: station, otherNames: [] }),
      compareLines,
    );
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    expect(sectionLooks(labelIn(fake, { change: 'closes', changeKind: 'stationClose', others: 'Á' }, LAYERS.stationCards))).toEqual([
      ['CLOSES', '', 0.55, mapColor(PALETTES.light.changes.stationClose)],
      ['\nA', '', 1.15, ''],
      ['\nÁ', 'Basemap Italic', 0.75, mapColor(PALETTES.light.otherNamesLabel)],
    ]);
    const header = (changeKind: StationProperties['changeKind']) =>
      sectionLooks(labelIn(fake, { change: 'closes until 1926', changeKind }, LAYERS.stationCards))[0];
    expect(header('stationSuspend')).toEqual(['CLOSES UNTIL 1926', '', 0.55, mapColor(PALETTES.light.changes.stationSuspend)]);
    expect((['stationResume', 'stationClose'] as const).map(kind => header(kind)?.[3])).toEqual(
      [PALETTES.light.changes.stationResume, PALETTES.light.changes.stationClose].map(mapColor),
    );
    // Renamed: from the name it had, softer, down a solid arrow in the colour of a rename, to the name it has.
    const renamed = { change: 'renamed', changeKind: 'rename', formerName: 'Old A', formerOthers: 'Старе А', others: 'А' } as const;
    expect(sectionLooks(labelIn(fake, renamed, LAYERS.stationCards))).toEqual([
      ['Old A', '', 0.9, mapColor(PALETTES.light.otherNamesLabel)],
      ['\nСтаре А', 'Basemap Italic', 0.65, mapColor(PALETTES.light.otherNamesLabel)],
      ['\n\u{2B07}', '', 1, mapColor(PALETTES.light.changes.rename)],
      ['\nA', '', 1.15, ''],
      ['\nА', 'Basemap Italic', 0.75, mapColor(PALETTES.light.otherNamesLabel)],
    ]);
  });

  test("stands a card on a box in the labels' halo colour, an image MapLibre colours and stretches round the text", () => {
    const { fake, layer } = installed();
    const card = fake.layers.get(LAYERS.stationCards);
    expect(card?.layout).toMatchObject({ 'icon-image': CARD_IMAGE.id, 'icon-text-fit': 'both', 'text-allow-overlap': true, 'icon-allow-overlap': true });
    expect(card?.paint).toMatchObject({ 'icon-color': PALETTES.light.labelHalo, 'text-color': PALETTES.light.label });
    expect(fake.icons.get(CARD_IMAGE.id)?.options).toMatchObject({ sdf: true });
    layer.applyPalette(PALETTES.dark);
    expect(fake.layers.get(LAYERS.stationCards)?.paint['icon-color']).toBe(PALETTES.dark.labelHalo);
  });

  test('stands a card clear of its dot and the ring round it at any zoom, a name of 30 letters on one line', () => {
    const { fake } = installed();
    const card = fake.layers.get(LAYERS.stationCards);
    const ring = fake.layers.get(LAYERS.selection);
    // Read as MapLibre reads them, at a zoom, by the spec's own entries.
    const valueAt = (value: unknown, spec: unknown, zoom: number) => {
      const parsed = expression.createExpression(value, spec as never);
      if (parsed.result !== 'success') throw new Error('not an expression MapLibre reads');
      return parsed.value.evaluate({ zoom }, { type: 1, properties: {} } as never) as number;
    };
    const padding = (card?.layout['icon-text-fit-padding'] as number[])[3] ?? 0;
    for (const zoom of [CITY_ZOOM, STREET_ZOOM]) {
      const size = valueAt(card?.layout['text-size'], latest.layout_symbol['text-size'], zoom);
      const boxFromDot = Number(card?.layout['text-radial-offset']) * size - padding;
      const ringOut = valueAt(ring?.paint['circle-radius'], latest.paint_circle['circle-radius'], zoom) + Number(ring?.paint['circle-stroke-width']);
      expect(boxFromDot).toBeGreaterThan(ringOut);
    }
    expect(card?.layout).not.toHaveProperty('text-offset');
    expect(card?.layout['text-max-width']).toBeGreaterThanOrEqual(20);
  });

  test('sets a card flush left under what it does, and a renamed one centred, its arrow between the names', () => {
    const { fake } = installed();
    const parsed = expression.createExpression(fake.layers.get(LAYERS.stationCards)?.layout['text-justify'], latest.layout_symbol['text-justify'] as never);
    if (parsed.result !== 'success') throw new Error('the justification is not an expression MapLibre reads');
    const justified = (changeKind: StationProperties['changeKind']) => parsed.value.evaluate({ zoom: 14 }, { type: 1, properties: { changeKind } } as never);
    expect((['rename', 'stationClose', 'stationSuspend', 'stationResume'] as const).map(kind => justified(kind))).toEqual(['center', 'left', 'left', 'left']);
  });

  test("names a station, no more, whatever its line's step does to it: that is the caption's to say", () => {
    const { fake } = installed();
    const label = (properties: Partial<StationProperties>) =>
      labelIn(fake, properties)
        .map(section => section.text)
        .join('');
    expect([label({ closing: true }), label({ highlighted: true }), label({ highlighted: true, planned: true }), label({})]).toEqual(['A', 'A', 'A', 'A']);
  });

  test('writes a name the step shows as the label it becomes once the step ends: its size, its place, its halo', () => {
    const { fake } = installed();
    const [plain, marked] = [LAYERS.labels, LAYERS.newLabels].map(id => fake.layers.get(id));
    for (const property of ['text-size', 'text-variable-anchor', 'text-radial-offset', 'text-font', 'text-field'] as const)
      expect(marked?.layout[property]).toEqual(plain?.layout[property]);
    expect(marked?.paint['text-halo-width']).toBe(plain?.paint['text-halo-width']);
  });

  test('moves a label crowded on the right of its dot to a free side, rather than leaving it out', () => {
    const { fake } = installed();
    expect(fake.layers.get(LAYERS.labels)?.layout['text-variable-anchor']).toBe(NAME_SIDES);
    expect(NAME_SIDES[0]).toBe('left');
    expect(new Set(NAME_SIDES)).toEqual(new Set(['left', 'right', 'top', 'bottom']));
  });

  test('keeps a name the step shows, close in, as the step ends, where it stays the label; farther out, where no label shows, it goes with the step', () => {
    const { fake } = installed();
    const look = { labelOpacity: 1, markOpacity: 0.2 };
    expect([LABEL_MIN_ZOOM - 1, LABEL_MIN_ZOOM, LABEL_MIN_ZOOM + 2].map(zoom => nameOpacityIn(fake, LAYERS.newLabels, zoom, look))).toEqual([0.2, 1, 1]);
    // A card goes with its step wherever it is.
    expect([LABEL_MIN_ZOOM - 1, LABEL_MIN_ZOOM + 2].map(zoom => nameOpacityIn(fake, LAYERS.stationCards, zoom, look))).toEqual([0.2, 0.2]);
    expect(nameOpacityIn(fake, LAYERS.labels, LABEL_MIN_ZOOM + 2, look)).toBe(1);
  });

  test("writes a station's names in other languages under its name, smaller, in the basemap's italic and a softer colour", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new StationLayer(
      fake.map,
      () => [0, 0],
      station => ({ name: station, otherNames: [] }),
      compareLines,
    );
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    expect(sectionLooks(labelIn(fake, { others: 'Á', highlighted: true }))).toEqual([
      ['A', '', 1, ''],
      ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.otherNamesLabel)],
    ]);
  });

  test("rings an interchange dark round its white dot, a planned one, all but hollow, in the labels' colour, and any other station in its line's", () => {
    const { fake, layer } = installed();
    layer.applyPalette(PALETTES.dark);
    // Read as MapLibre reads it, by the spec's own entry for a ring's colour, whose JSON is typed loosely.
    const colorIn = (value: unknown, properties: Partial<StationProperties> = {}) => {
      const parsed = expression.createExpression(value, latest.paint_circle['circle-stroke-color'] as never);
      if (parsed.result !== 'success') throw new Error('the ring is not an expression MapLibre reads');
      return String(
        parsed.value.evaluate({ zoom: 14 }, { type: 1, properties: { color: '#f00', interchange: false, planned: false, ...properties } } as never),
      );
    };
    const ring = (properties: Partial<StationProperties>) => colorIn(fake.layers.get(LAYERS.stations)?.paint['circle-stroke-color'], properties);
    const colorOf = (hex: string) => colorIn(hex);
    expect(ring({ interchange: true })).toBe(colorOf(PALETTES.dark.interchangeRing));
    expect(ring({ interchange: true, planned: true })).toBe(colorOf(PALETTES.dark.label));
    expect(ring({ planned: true })).toBe(colorOf('#f00'));
    expect(ring({})).toBe(colorOf('#f00'));
  });

  test('sends MapLibre nothing for a frame whose stations look as the last: a growing line changes none most frames', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations }));
    const sends = fake.sends.get(SOURCES.stations);
    layer.update(frameOf({ stations, since: sinceOf(0.1) }));
    layer.update(frameOf({ stations, since: sinceOf(0.2) }));
    expect(fake.sends.get(SOURCES.stations)).toBe(sends);
    // A station reached: sent.
    layer.update(frameOf({ stations: new Map([...stations, [stationId('bb'), new Map([[lineId('red'), '#f00']])]]) }));
    expect(fake.sends.get(SOURCES.stations)).toBe(sends! + 1);
  });

  test('rings the selected station, names stations or not, and fades them behind a route', () => {
    const { fake, layer } = installed();
    layer.select(stationId('bb'));
    expect(fake.data.get(SOURCES.selection)).toMatchObject({ features: [{ geometry: { coordinates: [2, 0] } }] });
    layer.select(null);
    expect(fake.data.get(SOURCES.selection)).toEqual({ type: 'FeatureCollection', features: [] });

    layer.showLabels(false);
    for (const named of [LAYERS.labels, LAYERS.newLabels, LAYERS.stationCards]) expect(fake.layers.get(named)?.layout.visibility).toBe('none');

    layer.fade(true);
    expect(fake.layers.get(LAYERS.stations)?.paint['circle-stroke-opacity']).toEqual(['*', 0.25, ['coalesce', ['feature-state', 'opacity'], 1]]);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-opacity']).toEqual(['*', 0, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
    expect(fake.layers.get(LAYERS.stationCards)?.paint['icon-opacity']).toEqual(['*', 0, ['coalesce', ['feature-state', 'markOpacity'], 1]]);
    expect(nameOpacityIn(fake, LAYERS.newLabels, LABEL_MIN_ZOOM + 2, { labelOpacity: 1, markOpacity: 1 })).toBe(0);
    layer.fade(false);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-opacity']).toEqual(['*', 1, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-color']).toBe(PALETTES.light.label);
  });

  test('finds the station drawn under a point', () => {
    const { fake, layer } = installed();
    expect(layer.stationAt([0, 0])).toBeNull();
    fake.rendered.push({ properties: { id: 'a' } });
    // Only a dot it drew is a station: an id it never gave is none.
    expect(layer.stationAt([0, 0])).toBeNull();
    layer.update(frameOf({ stations: new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]) }));
    expect(layer.stationAt([0, 0])).toBe('a');
    // The one under the point, of all those drawn.
    layer.update(
      frameOf({
        stations: new Map([
          [stationId('a'), new Map([[lineId('red'), '#f00']])],
          [stationId('bb'), new Map([[lineId('red'), '#f00']])],
        ]),
      }),
    );
    fake.rendered[0] = { properties: { id: 'bb' } };
    expect(layer.stationAt([0, 0])).toBe('bb');
    // Among those drawn last: one off the map is none.
    layer.update(frameOf({}));
    expect(layer.stationAt([0, 0])).toBeNull();
  });

  test('writes what a station is under its name, and names those gone for good in grey, under every other name', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    const statuses = new Map([
      [stationId('a'), 'closed until August 2006'],
      [stationId('bb'), 'closed 1973'],
    ]);
    layer.update(frameOf({ stations, statuses, gone: [stationId('bb')] }));
    expect(dots(fake).map(dot => dot.properties.status)).toEqual(['closed until August 2006']);
    expect(fake.featuresIn<PointFeature<GoneLabelProperties>>(SOURCES.goneLabels).map(feature => feature.properties)).toEqual([
      { id: 'bb', name: 'BB', others: 'Бб\nBé', status: 'closed 1973' },
    ]);
    const order = [...fake.layers.keys()];
    expect(order.indexOf(LAYERS.goneLabels)).toBeLessThan(order.indexOf(LAYERS.labels));
    expect(fake.layers.get(LAYERS.goneLabels)).toMatchObject({ minzoom: LABEL_MIN_ZOOM, paint: { 'text-color': PALETTES.light.gone } });
    layer.fade(true);
    expect(fake.layers.get(LAYERS.goneLabels)?.paint['text-opacity']).toBe(0);
  });
});
