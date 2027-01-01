import type { StationId } from '@raillineage/parser/network.types';
import { pushTo } from '@raillineage/utils/collection.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { offsetKm, sliceAlong } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineSegment, TrackSegment } from '../engine/engine.types';

// Where the marks of what is closed for a spell go on the map: a stretch's pill, and a line's badge
// beside a station the rest of whose lines call. The one place it is worked out, from the track.

/** How far along a line's track from a station the way it leaves is taken, km: past a kink at the platform. */
const LEAVING_KM = 0.15;

/** A walk along a stretch: its segments in turn. */
type Walk = TrackSegment[];

/**
 * Walks a stretch's track from a station, station to station, while a segment is left there: the
 * segments taken from those left.
 *
 * @param from - The station it starts at.
 * @param freeAt - The segments left at a station.
 * @param remaining - The segments left; those walked are taken from it.
 * @returns The walk.
 */
const walkFrom = (from: StationId, freeAt: (station: StationId) => TrackSegment[], remaining: Set<TrackSegment>): Walk => {
  const walk: Walk = [];
  let station = from;
  for (let segment = freeAt(station)[0]; segment; segment = freeAt(station)[0]) {
    remaining.delete(segment);
    walk.push(segment);
    station = segment.stationA === station ? segment.stationB : segment.stationA;
  }
  return walk;
};

/**
 * A stretch's track as walks, to find its middle on: each from an end, station to station; a branch, or
 * what a loop leaves, a walk of its own.
 *
 * @param lineSegments - The stretch's line segments.
 * @returns The walks.
 */
const walksOf = (lineSegments: readonly LineSegment[]): Walk[] => {
  const remaining = new Set(lineSegments.map(lineSegment => lineSegment.segment));
  const segmentsAt = new Map<StationId, TrackSegment[]>();
  for (const segment of remaining) for (const station of [segment.stationA, segment.stationB]) pushTo(segmentsAt, station, segment);
  const freeAt = (station: StationId) => (segmentsAt.get(station) ?? []).filter(segment => remaining.has(segment));
  const isEnd = (station: StationId) => freeAt(station).length === 1;
  const walks: Walk[] = [];
  while (remaining.size > 0) {
    const first = [...remaining].find(segment => isEnd(segment.stationA) || isEnd(segment.stationB)) ?? required([...remaining][0], 'a segment left');
    walks.push(walkFrom(isEnd(first.stationB) && !isEnd(first.stationA) ? first.stationB : first.stationA, freeAt, remaining));
  }
  return walks;
};

/**
 * Where a walk's middle is: half way along the segment it falls on, between two stations, so a mark
 * there covers none; and how long the walk is.
 *
 * @param walk - The walk.
 * @returns The point, and its length, km.
 */
const middleOf = (walk: Walk): { point: LngLat; lengthKm: number } => {
  const lengthKm = walk.reduce((total, segment) => total + segment.lengthKm, 0);
  let middle = required(walk[0], 'a segment walked');
  let walked = 0;
  for (const segment of walk) {
    middle = segment;
    walked += segment.lengthKm;
    if (walked >= lengthKm / 2) break;
  }
  const { coordinates, distances, lengthKm: segmentKm } = middle;
  return { point: required(sliceAlong(coordinates, distances, segmentKm / 2).at(-1), 'a point on the segment'), lengthKm };
};

/**
 * Where a stretch closed for a spell says so, once for it: at the middle of its longest walk, half way
 * along the segment that falls on, between two stations.
 *
 * @param lineSegments - The stretch's line segments.
 * @returns The point.
 */
export const pillAt = (lineSegments: readonly LineSegment[]): LngLat =>
  required(
    walksOf(lineSegments)
      .map(middleOf)
      .toSorted((first, second) => second.lengthKm - first.lengthKm)[0],
    'a walk of the stretch',
  ).point;

/**
 * Where a segment leaves a station, and which way, a unit on the ground: east, then north.
 *
 * @param segment - The segment, at the station.
 * @param station - The station, at one of its ends.
 * @returns The station's point on it, and the way.
 */
export const leavingAt = (segment: TrackSegment, station: StationId): { at: LngLat; way: [number, number] } => {
  const forwards = segment.stationA === station;
  const ahead = sliceAlong(
    forwards ? segment.coordinates : segment.reversedCoordinates,
    forwards ? segment.distances : segment.reversedDistances,
    Math.min(LEAVING_KM, segment.lengthKm / 2),
  );
  const point = required(ahead[0], 'the station');
  const [east, north] = offsetKm(point, required(ahead.at(-1), 'a point along'));
  const length = Math.hypot(east, north);
  return { at: point, way: length > 0 ? [east / length, north / length] : [0, 1] };
};
