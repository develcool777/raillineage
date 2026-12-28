import type { CoverageCells, ReachInfo, RouteInfo, Theme } from '@raillineage/engine/facts.types';
import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { StationId } from '@raillineage/parser/network.types';
import { channelsOf } from '@raillineage/utils/color.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { othersOf } from '../layers/label.utils';
import type { PointFeature, ReachStopProperties, ReachTrackFeature, RouteFeature, RouteStopProperties } from '../layers/snapshot.types';
import { pointFeature } from '../layers/snapshot.utils';
import { easeInOut } from '../support/drawing.utils';
import type { MapText } from '../transitMap.types';
import {
  COVERAGE_ALPHA,
  COVERAGE_FADE_SECONDS,
  GAIN_ALPHA,
  GAIN_COLOR,
  GAIN_HOLD_SECONDS,
  GAIN_SPREAD_SECONDS,
  UNCOVERED_ALPHA,
  UNCOVERED_COLOR,
} from './overlay.constants';
import type { CoverageDrawing, CoverageMotion, GainSpread, RouteStopKind, RouteStopMark, StationNamer } from './overlay.types';

/**
 * A route's track: each ride along its segments in its line's colour, each walk straight from one
 * station to the other.
 *
 * @param geometry - Where the network's track and stations are.
 * @param route - The route, or `null`.
 * @param theme - The theme, for its lines' colours.
 * @returns Its stretches; none without a route.
 */
export const routeTrack = (geometry: NetworkGeometry, route: RouteInfo | null, theme: Theme): RouteFeature[] =>
  (route?.legs ?? []).flatMap((leg, position): RouteFeature[] => {
    if (leg.kind === 'walk') {
      return [
        {
          type: 'Feature',
          properties: { color: '', walk: true },
          geometry: { type: 'LineString', coordinates: [geometry.coordinateOf(leg.from), geometry.coordinateOf(leg.to)] },
        },
      ];
    }
    return (route?.segments[position] ?? []).map(segment => ({
      type: 'Feature',
      properties: { color: leg.line.color[theme], walk: false },
      geometry: { type: 'LineString', coordinates: geometry.trackOf(segment).coordinates },
    }));
  });

/**
 * A route's stops, marked where they are and named.
 *
 * @param geometry - Where the network's stations are.
 * @param names - Each station's names at the moment drawn.
 * @param route - The route, or `null`.
 * @param theme - The theme, for its lines' colours.
 * @returns Its stops; none without a route.
 */
export const routeStops = (geometry: NetworkGeometry, names: StationNamer, route: RouteInfo | null, theme: Theme): PointFeature<RouteStopProperties>[] =>
  route
    ? routeStopMarks(route, theme).map(mark => {
        const named = names(mark.station);
        return pointFeature(geometry.coordinateOf(mark.station), { kind: mark.kind, color: mark.color, name: named.name, others: othersOf(named) });
      })
    : [];

/** Which mark a stop keeps when two legs give it one: a change outranks a stop passed, the end both; of two alike, the later (at a change, the line boarded). */
const RANK: Record<RouteStopKind, number> = { pass: 0, board: 1, end: 2 };

/**
 * The stops a route marks on the map, once each: every stop a ride passes, a ring where each ride
 * begins or ends (its start, and every change, a walk's included), and the end.
 *
 * @param route - The route.
 * @param theme - The theme, for its lines' colours.
 * @returns Each stop with its mark, in the order the route reaches them.
 */
export const routeStopMarks = (route: RouteInfo, theme: Theme): RouteStopMark[] => {
  const marks = new Map<StationId, RouteStopMark>();
  const mark = (station: StationId, kind: RouteStopKind, color: string) => {
    const known = marks.get(station);
    if (!known || RANK[kind] >= RANK[known.kind]) marks.set(station, { station, kind, color });
  };
  for (const leg of route.legs) {
    if (leg.kind !== 'ride') continue;
    // Where a ride begins or ends is a change, its start, or (marked below) its end.
    for (const [place, stop] of leg.stops.entries()) mark(stop, place === 0 || place === leg.stops.length - 1 ? 'board' : 'pass', leg.line.color[theme]);
  }
  const lastRide = route.legs.findLast(leg => leg.kind === 'ride');
  mark(route.to, 'end', lastRide?.kind === 'ride' ? lastRide.line.color[theme] : '');
  return [...marks.values()];
};

/**
 * A band's colour.
 *
 * @param reach - The reach.
 * @param band - The band's place in its bands.
 * @returns Its colour.
 */
const bandColor = (reach: ReachInfo, band: number): string => required(reach.bands[band], `reach band ${band}`).color;

/**
 * The track a reach colours, each segment in its band's colour.
 *
 * @param geometry - Where the network's track runs.
 * @param reach - The reach, or `null`.
 * @returns The track; none without a reach.
 */
export const reachTrack = (geometry: NetworkGeometry, reach: ReachInfo | null): ReachTrackFeature[] => {
  if (!reach) return [];
  return reach.track.map(({ segment, band }) => ({
    type: 'Feature',
    properties: { color: bandColor(reach, band) },
    geometry: { type: 'LineString', coordinates: geometry.trackOf(segment).coordinates },
  }));
};

/**
 * The stations a reach gets to, each in its band's colour and named with its time, the start first.
 *
 * @param geometry - Where the network's stations are.
 * @param names - Each station's names at the moment drawn.
 * @param reach - The reach, or `null`.
 * @param reached - A station named with its time, the app's words (`MapText.reached`).
 * @returns The stations; none without a reach.
 */
export const reachStops = (
  geometry: NetworkGeometry,
  names: StationNamer,
  reach: ReachInfo | null,
  reached: MapText['reached'],
): PointFeature<ReachStopProperties>[] => {
  if (!reach) return [];
  const from = names(reach.from);
  return [
    pointFeature(geometry.coordinateOf(reach.from), { color: bandColor(reach, 0), label: from.name, others: othersOf(from), minutes: 0, origin: true }),
    ...reach.stations.map(station => {
      const named = names(station.id);
      return pointFeature(geometry.coordinateOf(station.id), {
        color: bandColor(reach, station.band),
        label: reached(named.name, station.minutes),
        others: othersOf(named),
        minutes: station.minutes,
        origin: false,
      });
    }),
  ];
};

/**
 * The city's coverage as an image, a pixel to a cell: each cell in its band's colour, the rest of the
 * city tinted, outside it clear; and, with what it gains, each cell gained as far as it has spread in
 * the gain's own colour.
 *
 * @param coverage - The city, cell by cell.
 * @param spread - What it gains and how far it has spread; `null` for none.
 * @returns RGBA pixels, row by row, the first row the northernmost.
 */
export const coverageImage = (coverage: CoverageCells, spread: GainSpread | null = null): Uint8ClampedArray => {
  const pixels = new Uint8ClampedArray(coverage.cells.length * 4);
  const colors = coverage.bands.map(band => [...channelsOf(band.color), COVERAGE_ALPHA]);
  const uncovered = [...channelsOf(UNCOVERED_COLOR), UNCOVERED_ALPHA];
  const gainedColor = [...channelsOf(GAIN_COLOR), GAIN_ALPHA];
  for (const [cell, band] of coverage.cells.entries()) {
    // Outside the city stays clear; past the last band is the city beyond them all, unless gained.
    if (band < 0) continue;
    const gained = spread !== null && (spread.gained[cell] ?? Infinity) <= spread.reached;
    pixels.set(gained ? gainedColor : (colors[band] ?? uncovered), cell * 4);
  }
  return pixels;
};

/**
 * What the map draws of a city's coverage: the city shaded by the distance to the nearest station,
 * what it gains spreading over it if it is drawn with it, and its outline.
 *
 * @param coverage - The city, cell by cell, at the moment shown (with a gain, the moment it gains on).
 * @param boundary - The city's outline.
 * @param spread - What it gains and how far it has spread; `null` for none.
 * @returns The drawing.
 */
export const coverageDrawing = (coverage: CoverageCells, boundary: CityBoundary, spread: GainSpread | null = null): NonNullable<CoverageDrawing> => ({
  image: { width: coverage.columns, height: coverage.rows, pixels: coverageImage(coverage, spread) },
  corners: coverage.corners,
  outline: boundary.polygons.flat().map(ring => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: ring } })),
});

/**
 * How far coverage has come in, a while after it opens: it fades in (`COVERAGE_FADE_SECONDS`); drawn with
 * what it gains, the earlier coverage then shows alone (`GAIN_HOLD_SECONDS`), and the gain spreads out
 * from its stations, slow in and slow out (`GAIN_SPREAD_SECONDS`).
 *
 * @param seconds - How long since it opened.
 * @param gains - Whether it is drawn with what it gains.
 * @returns How strongly it shows, and how far the gain has spread.
 */
export const coverageMotionAt = (seconds: number, gains: boolean): CoverageMotion => {
  const spreading = (seconds - COVERAGE_FADE_SECONDS - GAIN_HOLD_SECONDS) / GAIN_SPREAD_SECONDS;
  return { opacity: clamp(seconds / COVERAGE_FADE_SECONDS, 0, 1), spread: gains ? clamp(easeInOut(clamp(spreading, 0, 1)), 0, 1) : 1 };
};

/**
 * Whether coverage has come all the way in, a while after it opens: faded in, and what it gains spread.
 *
 * @param seconds - How long since it opened.
 * @param gains - Whether it is drawn with what it gains.
 * @returns Whether it has.
 */
export const coverageSettled = (seconds: number, gains: boolean): boolean => {
  const motion = coverageMotionAt(seconds, gains);
  return motion.opacity === 1 && motion.spread === 1;
};
