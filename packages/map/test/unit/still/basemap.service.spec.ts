import { getWorkerUrl, type LayerSpecification, type MapOptions, setWorkerUrl } from 'maplibre-gl';
import { describe, expect, test } from 'vitest';
import { basemapOptions } from '../../../src/layers/basemap.utils';
import { LINE_LAYOUT } from '../../../src/layers/ids.constants';
import { PALETTES } from '../../../src/layers/theme.constants';
import { STILL_LINE_WIDTH, STILL_TRACK } from '../../../src/still/basemap.constants';
import { BasemapStill } from '../../../src/still/basemap.service';
import type { StillShown } from '../../../src/still/basemap.types';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { LAND_LAYER } from '../../support/fakeMap.constants';

/** A still of a small view, light: a box round its middle, its track a line each way, the second not built. */
const SHOWN: StillShown = {
  theme: 'light',
  bounds: [
    [0.4, 51.4],
    [0.6, 51.6],
  ],
  padding: 18,
  maxZoom: 11,
  track: [
    {
      color: '#ff0000',
      paths: [
        [
          [0, 51],
          [1, 52],
        ],
      ],
    },
    {
      color: '#0000ff',
      paths: [
        [
          [0, 52],
          [1, 51],
        ],
      ],
      dashed: true,
    },
  ],
};

/** The basemap's street names and its roads, each shown only on a full basemap, the names only where asked for. */
const STREETS: LayerSpecification[] = [
  { id: 'road', type: 'line', source: 'tiles', 'source-layer': 'transportation' },
  { id: 'road-name', type: 'symbol', source: 'tiles', 'source-layer': 'transportation_name' },
];

/**
 * A still on a stand-in, its basemap a background layer, its roads and their names, drawn in an element laid out at
 * 400 × 225.
 *
 * @param shown - What it shows, over the test's own.
 * @param workerUrl - The worker it gives MapLibre, if any.
 * @returns It, its stand-in, the element, what its map was made with, and the basemap's land colour.
 */
const stillOf = (shown: Partial<StillShown> = {}, workerUrl?: string) => {
  const fake = fakeMap([LAND_LAYER, ...STREETS]);
  Object.assign(fake.view, { width: 400, height: 225 });
  const made: MapOptions[] = [];
  const container = document.createElement('div');
  const still = new BasemapStill({
    ...SHOWN,
    ...shown,
    ...(workerUrl !== undefined && { workerUrl }),
    container,
    createMap: options => {
      made.push(options);
      return fake.map;
    },
  });
  return { still, fake, container, made, land: () => fake.layers.get(LAND_LAYER.id)?.paint['background-color'] };
};

describe('BasemapStill', () => {
  test('is made in the element given, the basemap still and its credits left to the page, framed at once round its box', () => {
    const { fake, container, made } = stillOf();
    expect(made).toEqual([{ container, ...basemapOptions(), transformStyle: expect.any(Function), interactive: false, attributionControl: false }]);
    expect(fake.moves).toEqual([expect.objectContaining({ kind: 'jump', target: [expect.closeTo(0.5), expect.closeTo(51.5)] })]);
  });

  test('frames its box inside the padding asked for, no closer than its `maxZoom`', () => {
    const zoomOf = (shown: Partial<StillShown>) => Number(stillOf(shown).fake.moves.at(-1)?.options.zoom);
    const room = (padding: number) => (225 - padding * 2) / (0.2 * 1.6);
    expect(zoomOf({ maxZoom: 20 })).toBeCloseTo(Math.log2(room(18) / (512 / 360)));
    expect(zoomOf({ maxZoom: 20, padding: 60 })).toBeCloseTo(Math.log2(room(60) / (512 / 360)));
    expect(zoomOf({ maxZoom: 7 })).toBe(7);
  });

  test('refuses a box its padding leaves no room to frame', () => {
    expect(() => stillOf({ padding: 120 })).toThrow('Missing a view of the box');
  });

  test("gives MapLibre the worker it is given, and leaves MapLibre's alone without one", () => {
    const before = getWorkerUrl();
    try {
      // MapLibre's own, whatever another test left.
      setWorkerUrl('blob:maplibres-own-worker');
      stillOf();
      expect(getWorkerUrl()).toBe('blob:maplibres-own-worker');
      stillOf({}, 'blob:the-maps-worker');
      expect(getWorkerUrl()).toBe('blob:the-maps-worker');
    } finally {
      setWorkerUrl(before);
    }
  });

  test("draws its track over the basemap once its style has loaded, in the theme's colours: solid, and dashed where not built", () => {
    const { fake, land } = stillOf();
    expect(fake.layers.has(STILL_TRACK.solid)).toBe(false);
    fake.fire('style.load');
    expect(land()).toBe(PALETTES.light.background);
    expect(fake.featuresIn(STILL_TRACK.source).map(feature => feature.properties)).toEqual([
      { color: '#ff0000', dashed: false },
      { color: '#0000ff', dashed: true },
    ]);
    expect([...fake.layers.keys()]).toEqual([LAND_LAYER.id, ...STREETS.map(({ id }) => id), STILL_TRACK.solid, STILL_TRACK.dashed]);
    const solid = { 'line-color': ['get', 'color'], 'line-width': STILL_LINE_WIDTH };
    expect(fake.layers.get(STILL_TRACK.solid)).toMatchObject({ layout: LINE_LAYOUT, paint: solid });
    // Its dashes square, as round caps would run one into the next.
    expect(fake.layers.get(STILL_TRACK.dashed)).toMatchObject({ layout: { 'line-join': 'round' }, paint: { ...solid, 'line-dasharray': [2, 1.6] } });
    expect(fake.layers.get(STILL_TRACK.dashed)?.layout).not.toHaveProperty('line-cap');
  });

  test('shows the whole basemap, its roads and their names', () => {
    const { fake } = stillOf();
    fake.fire('style.load');
    expect(STREETS.map(({ id }) => fake.layers.get(id)?.layout.visibility)).toEqual(['visible', 'visible']);
  });

  test('is drawn once its style has loaded, its track over it, and all of it is painted, its tiles in', () => {
    const { still, fake } = stillOf();
    const drawnNow = () => still.drawn;
    expect(drawnNow()).toBe(false);
    fake.fire('style.load');
    expect(drawnNow()).toBe(true);
    fake.view.tilesLoaded = false;
    expect(drawnNow()).toBe(false);
    Object.assign(fake.view, { tilesLoaded: true, loaded: false });
    expect(drawnNow()).toBe(false);
  });

  test('takes itself down', () => {
    const { still, fake } = stillOf();
    still.destroy();
    expect(fake.isRemoved()).toBe(true);
  });
});
