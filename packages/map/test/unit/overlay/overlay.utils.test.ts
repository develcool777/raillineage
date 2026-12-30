import type { CoverageCells, RouteInfo, RouteLegInfo } from '@raillineage/engine/facts.types';
import { TINY_WITH_HOLE as CITY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { StationId } from '@raillineage/parser/network.types';
import { asCity, lineId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { channelsOf } from '@raillineage/utils/color.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import {
  COVERAGE_ALPHA,
  COVERAGE_FADE_SECONDS,
  GAIN_ALPHA,
  GAIN_COLOR,
  GAIN_HOLD_SECONDS,
  GAIN_SPREAD_SECONDS,
  UNCOVERED_ALPHA,
} from '../../../src/overlay/overlay.constants';
import {
  coverageDrawing,
  coverageImage,
  coverageMotionAt,
  coverageSettled,
  reachStops,
  reachTrack,
  routeStopMarks,
  routeStops,
  routeTrack,
} from '../../../src/overlay/overlay.utils';
import { networkNow, playbackOf, standAt } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';
/** How far one gets from A in 1955, when red runs A–B–C–D, the network it is found on, and its stations' names then. */
const reachFromA = () => {
  const playback = playbackOf(asCity(tinyNetwork()));
  standAt(playback, playback.facts.playheads.on(toTimestamp('1955-01-01')));
  const now = networkNow(playback);
  return { playback, reach: now.reach(stationId('a'))!, names: (station: StationId) => now.names(station) };
};

/** A city of 2 × 2 cells: one in each of two bands, one beyond them, one outside. */
const CELLS: CoverageCells = {
  columns: 2,
  rows: 2,
  corners: [
    [0, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ],
  bands: [
    { upTo: 400, label: 'near', color: '#0b7a75' },
    { upTo: 800, label: 'farther', color: '#1fa89f' },
  ],
  cells: Int8Array.from([0, 1, 2, -1]),
};

/**
 * A ride on a line through stops.
 *
 * @param color - The line's colour in the light theme, which is its id too; in the dark, upper case.
 * @param stops - The stops' ids, from where it is boarded.
 * @returns The leg.
 */
const ride = (color: string, stops: string[]): RouteLegInfo => ({
  kind: 'ride',
  line: { id: lineId(color), name: color, otherNames: [], color: { light: color, dark: color.toUpperCase() } },
  stops: stops.map(stationId),
  minutes: 0,
  km: 0,
});

/**
 * A route made of legs, from the first stop of the first to the given end.
 *
 * @param legs - Its legs.
 * @param to - Where it ends.
 * @returns The route.
 */
const routeOf = (legs: RouteLegInfo[], to: string): RouteInfo => ({
  from: stationId('a'),
  to: stationId(to),
  legs,
  minutes: 0,
  km: 0,
  changes: legs.length - 1,
  segments: [],
  best: [],
});

describe('OverlayUtils', () => {
  /** A route from A to D in 1935, along red, the network it runs on, and its stations' names then. */
  const routeAtoD = () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    standAt(playback, playback.facts.playheads.on(toTimestamp('1935-01-01')));
    const now = networkNow(playback);
    return { facts: playback.facts, route: now.routes(stationId('a'), stationId('d'))[0]!, names: (station: StationId) => now.names(station) };
  };

  describe('routeTrack', () => {
    test("draws each ride along its segments in its line's colour, a walk straight, and nothing without a route", () => {
      const { facts, route } = routeAtoD();
      expect(routeTrack(facts, route, 'light').map(feature => [feature.properties, feature.geometry.coordinates])).toEqual(
        [segmentId('a', 'b'), segmentId('b', 'c'), segmentId('c', 'd')].map(segment => [{ color: '#ff0000', walk: false }, facts.trackOf(segment).coordinates]),
      );
      const walk = { ...route, legs: [{ kind: 'walk' as const, from: route.from, to: route.to, minutes: 5 }], segments: [[]] };
      expect(routeTrack(facts, walk, 'light')).toEqual([
        {
          type: 'Feature',
          properties: { color: '', walk: true },
          geometry: { type: 'LineString', coordinates: [facts.coordinateOf(stationId('a')), facts.coordinateOf(stationId('d'))] },
        },
      ]);
      expect(routeTrack(facts, null, 'light')).toEqual([]);
    });
  });

  describe('routeStops', () => {
    test('marks each stop where it is, named as at the moment, and none without a route', () => {
      const { facts, route, names } = routeAtoD();
      const stops = routeStops(facts, names, route, 'light');
      expect(stops.map(stop => [stop.properties.name, stop.properties.others, stop.properties.kind])).toEqual([
        ['A', '', 'board'],
        ['B', '', 'pass'],
        ['C', '', 'pass'],
        ['D', 'Д', 'end'],
      ]);
      expect(stops[0]?.geometry.coordinates).toEqual(facts.coordinateOf(stationId('a')));
      expect(routeStops(facts, names, null, 'light')).toEqual([]);
    });
  });

  describe('routeStopMarks', () => {
    test('rings where each ride begins, passes the stops between, ends at the last', () => {
      const marks = routeStopMarks(routeOf([ride('red', ['a', 'b', 'c']), ride('blue', ['c', 'd', 'e'])], 'e'), 'light');
      expect(marks.map(entry => [entry.station, entry.kind, entry.color])).toEqual([
        ['a', 'board', 'red'],
        ['b', 'pass', 'red'],
        ['c', 'board', 'blue'],
        ['d', 'pass', 'blue'],
        ['e', 'end', 'blue'],
      ]);
    });

    test("colours each mark in its line's colour for the theme asked for", () => {
      const marks = routeStopMarks(routeOf([ride('red', ['a', 'b'])], 'b'), 'dark');
      expect(marks.map(entry => entry.color)).toEqual(['RED', 'RED']);
    });

    test('rings both ends of a walk, as changes', () => {
      const walk: RouteLegInfo = { kind: 'walk', from: stationId('c'), to: stationId('x'), minutes: 3 };
      const marks = routeStopMarks(routeOf([ride('red', ['a', 'c']), walk, ride('blue', ['x', 'e'])], 'e'), 'light');
      expect(marks.map(entry => [entry.station, entry.kind])).toEqual([
        ['a', 'board'],
        ['c', 'board'],
        ['x', 'board'],
        ['e', 'end'],
      ]);
    });
  });

  describe('reachTrack', () => {
    test("draws each segment the reach colours along its track, in its band's colour, and nothing without a reach", () => {
      const { playback, reach } = reachFromA();
      const track = reachTrack(playback.facts, reach);
      expect(track.map(feature => feature.geometry.coordinates)).toEqual(reach.track.map(({ segment }) => playback.facts.trackOf(segment).coordinates));
      expect(track.map(feature => feature.properties.color)).toEqual(reach.track.map(({ band }) => reach.bands[band]!.color));
      expect(reachTrack(playback.facts, null)).toEqual([]);
    });
  });

  describe('reachStops', () => {
    test('names the start apart and every other station with its time, and nothing without a reach', () => {
      const { playback, reach, names } = reachFromA();
      const stops = reachStops(playback.facts, names, reach, PLAIN_TEXT.reached);
      expect(stops[0]?.properties).toEqual({ color: reach.bands[0]!.color, label: 'A', others: '', minutes: 0, origin: true });
      expect(stops.slice(1).map(stop => stop.properties.label)).toEqual(
        reach.stations.map(station => `${names(station.id).name} · ${Math.round(station.minutes)} min`),
      );
      // D is named in another language too: under its label.
      expect(stops.find(stop => stop.properties.label.startsWith('D '))?.properties.others).toBe('Д');
      expect(stops.every(stop => !stop.properties.origin || stop === stops[0])).toBe(true);
      expect(reachStops(playback.facts, names, null, PLAIN_TEXT.reached)).toEqual([]);
    });
  });

  describe('coverageImage', () => {
    test("colours each cell in its band's colour, tints the rest of the city, and leaves outside it clear", () => {
      const pixels = coverageImage(CELLS);
      const pixelAt = (cell: number) => [...pixels.slice(cell * 4, cell * 4 + 4)];
      expect(pixelAt(0)).toEqual([0x0b, 0x7a, 0x75, COVERAGE_ALPHA]);
      expect(pixelAt(1)).toEqual([0x1f, 0xa8, 0x9f, COVERAGE_ALPHA]);
      expect(pixelAt(2)).toEqual([0x80, 0x80, 0x80, UNCOVERED_ALPHA]);
      expect(pixelAt(3)).toEqual([0, 0, 0, 0]);
    });

    test('shades each cell gained as far as the gain has spread in its own colour, over whatever was there', () => {
      const gained = Float32Array.from([Infinity, Infinity, 300, Infinity]);
      const pixelAt = (pixels: Uint8ClampedArray, cell: number) => [...pixels.slice(cell * 4, cell * 4 + 4)];
      expect(pixelAt(coverageImage(CELLS, { gained, reached: 500 }), 2)).toEqual([...channelsOf(GAIN_COLOR), GAIN_ALPHA]);
      // Not reached yet: the city as it was.
      expect(coverageImage(CELLS, { gained, reached: 200 })).toEqual(coverageImage(CELLS));
    });
  });

  describe('coverageMotionAt', () => {
    test('fades coverage in, then holds what was there, then spreads what it gains, slow in and slow out', () => {
      const hold = COVERAGE_FADE_SECONDS + GAIN_HOLD_SECONDS;
      expect(coverageMotionAt(0, true)).toEqual({ opacity: 0, spread: 0 });
      expect(coverageMotionAt(COVERAGE_FADE_SECONDS / 2, true).opacity).toBeCloseTo(0.5);
      expect(coverageMotionAt(hold, true)).toEqual({ opacity: 1, spread: 0 });
      expect(coverageMotionAt(hold + GAIN_SPREAD_SECONDS / 2, true).spread).toBeCloseTo(0.5);
      expect(coverageMotionAt(hold + GAIN_SPREAD_SECONDS / 4, true).spread).toBeLessThan(0.25);
      expect(coverageMotionAt(hold + GAIN_SPREAD_SECONDS, true)).toEqual({ opacity: 1, spread: 1 });
    });

    test('has nothing to spread for coverage without a gain', () => {
      expect(coverageMotionAt(0, false)).toEqual({ opacity: 0, spread: 1 });
      expect(coverageSettled(COVERAGE_FADE_SECONDS, false)).toBe(true);
      expect(coverageSettled(COVERAGE_FADE_SECONDS, true)).toBe(false);
      expect(coverageSettled(COVERAGE_FADE_SECONDS + GAIN_HOLD_SECONDS + GAIN_SPREAD_SECONDS, true)).toBe(true);
    });
  });

  describe('coverageDrawing', () => {
    test("draws the city's picture where it lies, and every ring of the outline", () => {
      const { facts } = playbackOf(asCity(tinyNetwork()));
      const cells = facts.coverage(CITY).cells(facts.playheads.on(toTimestamp('1915-01-01')).cursor, 1200);
      const drawing = coverageDrawing(cells, CITY);
      expect(drawing.image).toEqual({ width: cells.columns, height: cells.rows, pixels: coverageImage(cells) });
      expect(drawing.corners).toEqual(cells.corners);
      expect(drawing.outline.map(feature => feature.geometry.coordinates)).toEqual(CITY.polygons[0]);
    });
  });
});
