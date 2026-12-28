/** A `[longitude, latitude]` coordinate. */
export type LngLat = [number, number];

/** A bounding box: south-west and north-east corners. */
export type Bounds = [LngLat, LngLat];

/**
 * A polyline measured both ways: its points from its first end (`coordinates`) and from its last
 * (`reversedCoordinates`), and how far along each way every point lies, km (`cumulativeDistances`).
 * A stretch of it is read from either end (`sliceFrom`, `pointFrom`).
 */
export type MeasuredPolyline = {
  coordinates: readonly LngLat[];
  distances: readonly number[];
  reversedCoordinates: readonly LngLat[];
  reversedDistances: readonly number[];
};
