import type { SegmentId, StationId } from '@raillineage/parser/network.types';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';

// Where things are, by id: what the map draws everything it is told of at. Nothing here imports the
// engine, as with every answer's shape.

/** Direction of travel along a segment: 1 from station A to B, -1 from B to A. */
export type Travel = 1 | -1;

/**
 * A segment's track, by the id an answer names it by (the scene's, a change on the map's, a route's,
 * a reach's): between its two stations, measured both ways (a `MeasuredPolyline`, read from either end
 * with `sliceFrom` and `pointFrom`), so part of it is drawn from either of them.
 */
export type SegmentTrack = {
  /** Its id (`CitySegment.id`): its stations', or its own where two stations are joined twice. */
  id: SegmentId;
  stationA: StationId;
  stationB: StationId;
  /** From station A to station B. */
  coordinates: LngLat[];
  /** From station B to station A. */
  reversedCoordinates: LngLat[];
  /** Distance along `coordinates` to each point, km. */
  distances: number[];
  /** Distance along `reversedCoordinates` to each point, km. */
  reversedDistances: number[];
  lengthKm: number;
  /** Its direction along its route, consistent with its neighbours': a line drawn beside others keeps to one side of them from one segment to the next. */
  travel: Travel;
};

/** Where things are, by id (`NetworkFacts`): what the map draws everything it is told of at. */
export type NetworkGeometry = {
  /** The network's extent: the box round its track as shown, its plan's included; `null` for one with none. */
  readonly extent: Bounds | null;
  /** Where a station is. */
  coordinateOf: (station: StationId) => LngLat;
  /** A segment's track, by its id. */
  trackOf: (segment: SegmentId) => SegmentTrack;
};
