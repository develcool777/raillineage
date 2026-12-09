import { expression, latest } from '@maplibre/maplibre-gl-style-spec';
import { lineId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { LAYERS, POP_IN_MS, PULSE_MS, SOURCES, TAG_IMAGE } from '../../../src/layers/ids.constants';
import type { PointFeature, PulseLook, PulseProperties, StationLook, StationProperties } from '../../../src/layers/snapshot.types';
import { StationLayer } from '../../../src/layers/stations.service';
import type { StationFrame } from '../../../src/layers/stations.types';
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
    // A station named in another language too: the one whose id is "bb".
    station => ({ name: station.toUpperCase(), otherNames: station === 'bb' ? ['Бб', 'Bé'] : [] }),
    compareLines,
  );
  layer.install(['Font']);
  layer.applyPalette(PALETTES.light);
  return { fake, layer };
};

const frameOf = (overrides: Partial<StationFrame>): StationFrame => ({
  now: 0,
  stations: new Map(),
  linked: new Set(),
  planned: new Set(),
  highlighted: new Set(),
  fading: new Map(),
  renamed: new Map(),
  spells: new Set(),
  newLabelOpacity: 1,
  instant: false,
  stepPlaying: false,
  ...overrides,
});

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
 * A station's label, as MapLibre writes it.
 *
 * @param fake - The stand-in map, its layers installed.
 * @param properties - The station's properties, over a plain one named "A".
 * @returns The label's sections.
 */
const labelIn = (fake: ReturnType<typeof fakeMap>, properties: Partial<StationProperties>, layer: string = LAYERS.newLabels) =>
  labelSections(fake.layers.get(layer)?.layout['text-field'], {
    name: 'A',
    local: '',
    former: '',
    closing: false,
    highlighted: false,
    planned: false,
    spell: false,
    ...properties,
  });

describe('StationLayer', () => {
  test('draws each station with a line: named, coloured by its first line, an interchange if it has more or a transfer', () => {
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
      [stationId('gone'), new Map()],
    ]);
    layer.update(frameOf({ stations, linked: new Set([stationId('ccc')]), planned: new Set([stationId('a')]), instant: true }));
    expect(
      dots(fake).map(dot => [
        dot.properties.id,
        dot.properties.name,
        dot.properties.local,
        dot.properties.color,
        dot.properties.interchange,
        dot.properties.planned,
      ]),
    ).toEqual([
      [stationId('a'), 'A', '', '#f00', false, true],
      [stationId('bb'), 'BB', 'Бб\nBé', '#00f', true, false],
      [stationId('ccc'), 'CCC', '', '#f00', true, false],
    ]);
    expect(dots(fake)[1]?.geometry.coordinates).toEqual([2, 0]);
    // Shown at once: settled, nothing more to draw.
    expect(dots(fake).every(dot => dot.properties.scale === 1 && dot.properties.opacity === 1)).toBe(true);
    expect(layer.animating).toBe(false);
  });

  test('pops a new station in, animating until it has settled', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations, now: 1000 }));
    expect(dots(fake)[0]?.properties.scale).toBeCloseTo(0);
    expect(dots(fake)[0]?.properties.opacity).toBe(0);
    expect(layer.animating).toBe(true);
    layer.update(frameOf({ stations, now: 1000 + POP_IN_MS / 2 }));
    expect(dots(fake)[0]?.properties.scale).toBeGreaterThan(1);
    layer.update(frameOf({ stations, now: 1000 + POP_IN_MS }));
    expect(dots(fake)[0]?.properties).toMatchObject({ scale: 1, opacity: 1 });
    expect(layer.animating).toBe(false);
  });

  test("pulses a step's new station once, fades its label with the step, and forgets the pulse once the step is over", () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    const highlighted = new Set([stationId('a')]);
    layer.update(frameOf({ stations, highlighted, stepPlaying: true, now: 0, newLabelOpacity: 0.5 }));
    expect(dots(fake)[0]?.properties).toMatchObject({ highlighted: true, labelOpacity: 0 });
    expect(pulses(fake)).toHaveLength(1);
    layer.update(frameOf({ stations, highlighted, stepPlaying: true, now: PULSE_MS / 2, newLabelOpacity: 0.5 }));
    expect(pulses(fake)[0]?.properties).toMatchObject({ color: '#f00', opacity: 0.5 });
    expect(dots(fake)[0]?.properties.labelOpacity).toBe(0.5);
    // Run out, but the step plays on: kept, so it does not pulse again; and nothing moves on its own, paused or not.
    layer.update(frameOf({ stations, highlighted, stepPlaying: true, now: PULSE_MS * 2 }));
    layer.update(frameOf({ stations, highlighted, stepPlaying: true, now: PULSE_MS * 2 + 1 }));
    expect(pulses(fake)).toEqual([]);
    expect(layer.animating).toBe(false);
    // The step over, it is forgotten: another may pulse it.
    layer.update(frameOf({ stations, now: PULSE_MS * 3 }));
    layer.update(frameOf({ stations, highlighted, stepPlaying: true, now: PULSE_MS * 4 }));
    expect(pulses(fake)).toHaveLength(1);
  });

  test('fades a closing station, and pops a station back in that left and returned', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations, instant: true }));
    layer.update(frameOf({ stations, fading: new Map([[stationId('a'), 0.25]]), now: 10 }));
    expect(dots(fake)[0]?.properties.opacity).toBe(0.25);
    layer.update(frameOf({ now: 20 }));
    expect(dots(fake)).toEqual([]);
    layer.update(frameOf({ stations, now: 30 }));
    expect(dots(fake)[0]?.properties.scale).toBeCloseTo(0);
  });

  test('tags a renamed station with the name it had, and labels a closing one closed, its name up while its dot goes and a ring closing in', () => {
    const { fake, layer } = installed();
    const stations = new Map([
      [stationId('a'), new Map([[lineId('red'), '#f00']])],
      [stationId('bb'), new Map([[lineId('red'), '#f00']])],
    ]);
    layer.update(frameOf({ stations, instant: true }));
    const step = {
      stations,
      highlighted: new Set([stationId('a')]),
      renamed: new Map([[stationId('a'), 'Old A']]),
      fading: new Map([[stationId('bb'), 0]]),
      stepPlaying: true,
    };
    layer.update(frameOf({ ...step, now: 0 }));
    layer.update(frameOf({ ...step, now: PULSE_MS / 4 }));
    const [renamed, closing] = dots(fake);
    expect(renamed?.properties).toMatchObject({ former: 'Old A', closing: false, highlighted: true });
    expect(closing?.properties).toMatchObject({ former: '', closing: true, opacity: 0, labelOpacity: 1 });
    // The new station's ring grows; the closing one's shrinks.
    const radii = pulses(fake).map(pulse => pulse.properties.radius);
    expect(radii).toHaveLength(2);
    expect(radii[0]).toBeLessThan(radii[1]!);
    // Both named at any zoom, the rest only when close: the renamed one by its tag, the closing one by its label.
    expect(fake.layers.get(LAYERS.renameTags)?.filter).toEqual(['!=', ['get', 'former'], '']);
    expect(fake.layers.get(LAYERS.newLabels)?.filter).toEqual([
      'all',
      ['any', ['get', 'highlighted'], ['get', 'closing']],
      ['!', ['!=', ['get', 'former'], '']],
    ]);
  });

  test("writes a renamed station's tag: that it was renamed, its old name dimmed, its new one large, and its own language's under it", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new StationLayer(
      fake.map,
      () => [0, 0],
      station => ({ name: station, otherNames: [] }),
      compareLines,
    );
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    expect(sectionLooks(labelIn(fake, { highlighted: true, former: 'Old A', local: 'Á' }, LAYERS.renameTags))).toEqual([
      ['RENAMED', '', 0.55, mapColor(PALETTES.light.basemapText)],
      ['\nOld A', '', 0.8, mapColor(PALETTES.light.basemapText)],
      ['\nA', '', 1.15, ''],
      ['\nÁ', 'Basemap Italic', 0.75, mapColor(PALETTES.light.localLabel)],
    ]);
  });

  test("stands a tag on a box in the labels' halo colour, an image MapLibre colours and stretches round the text", () => {
    const { fake, layer } = installed();
    const tag = fake.layers.get(LAYERS.renameTags);
    expect(tag?.layout).toMatchObject({ 'icon-image': TAG_IMAGE.id, 'icon-text-fit': 'both', 'text-allow-overlap': true, 'icon-allow-overlap': true });
    expect(tag?.paint).toMatchObject({ 'icon-color': PALETTES.light.labelHalo, 'text-color': PALETTES.light.label });
    expect(fake.icons.get(TAG_IMAGE.id)?.options).toMatchObject({ sdf: true });
    layer.applyPalette(PALETTES.dark);
    expect(fake.layers.get(LAYERS.renameTags)?.paint['icon-color']).toBe(PALETTES.dark.labelHalo);
  });

  test('notes under a label what the step does to its station: closed (for now), opened, reopened, or planned', () => {
    const { fake } = installed();
    const label = (properties: Partial<StationProperties>) =>
      labelIn(fake, properties)
        .map(section => section.text)
        .join('');
    expect(label({ closing: true })).toBe('A\nclosed');
    expect(label({ highlighted: true })).toBe('A\nopened');
    expect(label({ closing: true, spell: true })).toBe('A\nclosed for now');
    expect(label({ highlighted: true, spell: true })).toBe('A\nreopened');
    expect(label({ highlighted: true, planned: true })).toBe('A\nplanned');
    expect(label({})).toBe('A');
  });

  test("writes a station's names in other languages under its name, smaller, in the basemap's italic and a softer colour, and the step's note under them", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new StationLayer(
      fake.map,
      () => [0, 0],
      station => ({ name: station, otherNames: [] }),
      compareLines,
    );
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    expect(sectionLooks(labelIn(fake, { local: 'Á', highlighted: true }))).toEqual([
      ['A', '', 1, ''],
      ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.localLabel)],
      ['\nopened', '', 0.8, mapColor(PALETTES.light.basemapText)],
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
    layer.update(frameOf({ stations, instant: true, stepPlaying: true, now: 0 }));
    const sends = fake.sends.get(SOURCES.stations);
    layer.update(frameOf({ stations, stepPlaying: true, now: 16 }));
    layer.update(frameOf({ stations, stepPlaying: true, now: 32 }));
    expect(fake.sends.get(SOURCES.stations)).toBe(sends);
    // A station reached: sent.
    layer.update(frameOf({ stations: new Map([...stations, [stationId('bb'), new Map([[lineId('red'), '#f00']])]]), stepPlaying: true, now: 48 }));
    expect(fake.sends.get(SOURCES.stations)).toBe(sends! + 1);
  });

  test('a jump in time forgets running pulses', () => {
    const { fake, layer } = installed();
    const stations = new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]);
    layer.update(frameOf({ stations, highlighted: new Set([stationId('a')]), stepPlaying: true }));
    layer.resetPulses();
    layer.update(frameOf({ stations, instant: true }));
    expect(pulses(fake)).toEqual([]);
  });

  test('rings the selected station, names stations or not, and fades them behind a route', () => {
    const { fake, layer } = installed();
    layer.select(stationId('bb'));
    expect(fake.data.get(SOURCES.selection)).toMatchObject({ features: [{ geometry: { coordinates: [2, 0] } }] });
    layer.select(null);
    expect(fake.data.get(SOURCES.selection)).toEqual({ type: 'FeatureCollection', features: [] });

    layer.showLabels(false);
    for (const named of [LAYERS.labels, LAYERS.newLabels, LAYERS.renameTags]) expect(fake.layers.get(named)?.layout.visibility).toBe('none');

    layer.fade(true);
    expect(fake.layers.get(LAYERS.stations)?.paint['circle-stroke-opacity']).toEqual(['*', 0.25, ['coalesce', ['feature-state', 'opacity'], 1]]);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-opacity']).toEqual(['*', 0, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
    expect(fake.layers.get(LAYERS.renameTags)?.paint['icon-opacity']).toEqual(['*', 0, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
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
    layer.update(frameOf({ stations: new Map([[stationId('a'), new Map([[lineId('red'), '#f00']])]]), instant: true }));
    expect(layer.stationAt([0, 0])).toBe('a');
  });
});
