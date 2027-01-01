import { KM_PER_DEGREE_LATITUDE, KM_PER_DEGREE_LONGITUDE_AT_EQUATOR, RADIANS_PER_DEGREE } from './geometry.constants.ts';
import type { Bounds, LngLat, MeasuredPolyline } from './geometry.types';
import { required } from './required.utils.ts';

/**
 * How far east and north one point is of another, by an equirectangular approximation at their own
 * latitude: degrees of longitude shrink towards the poles, so they are scaled by the cosine of the
 * points' mean latitude. Well under 1% off at city scale, in any city.
 *
 * @param from - The first point.
 * @param to - The second point.
 * @returns Km east and km north from `from` to `to`.
 */
export const offsetKm = (from: LngLat, to: LngLat): [number, number] => {
  const longitudeScale = Math.cos(((from[1] + to[1]) / 2) * RADIANS_PER_DEGREE);
  return [(to[0] - from[0]) * longitudeScale * KM_PER_DEGREE_LONGITUDE_AT_EQUATOR, (to[1] - from[1]) * KM_PER_DEGREE_LATITUDE];
};

/**
 * Distance between two points (`offsetKm`).
 *
 * @param from - The first point.
 * @param to - The second point.
 * @returns The distance in km.
 */
export const distanceKm = (from: LngLat, to: LngLat): number => Math.hypot(...offsetKm(from, to));

/**
 * How sharply a path turns at a point: 0° straight on, 180° straight back.
 *
 * @param before - The point it comes from.
 * @param corner - The point it turns at.
 * @param after - The point it goes on to.
 * @returns The turn, degrees, 0..180; 0 where two of the points are one.
 */
export const turnDegrees = (before: LngLat, corner: LngLat, after: LngLat): number => {
  const [inEast, inNorth] = offsetKm(before, corner);
  const [outEast, outNorth] = offsetKm(corner, after);
  const lengths = Math.hypot(inEast, inNorth) * Math.hypot(outEast, outNorth);
  if (lengths === 0) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (inEast * outEast + inNorth * outNorth) / lengths))) * 180) / Math.PI;
};

/**
 * The point a fraction of the way from one point to another.
 *
 * @param from - Where the fraction is 0.
 * @param to - Where the fraction is 1.
 * @param fraction - How far along, 0..1.
 * @returns The point.
 */
const interpolate = (from: LngLat, to: LngLat, fraction: number): LngLat => [from[0] + (to[0] - from[0]) * fraction, from[1] + (to[1] - from[1]) * fraction];

/**
 * How far along a polyline each of its points lies.
 *
 * @param coordinates - The polyline.
 * @returns The distance from the first point to each point, in km.
 */
export const cumulativeDistances = (coordinates: readonly LngLat[]): number[] => {
  const distances: number[] = [];
  let travelled = 0;
  for (const [index, point] of coordinates.entries()) {
    const previous = coordinates[index - 1];
    if (previous) travelled += distanceKm(previous, point);
    distances.push(travelled);
  }
  return distances;
};

/**
 * The first stretch of a polyline, ending on an interpolated point.
 *
 * @param coordinates - The polyline.
 * @param distances - Its `cumulativeDistances`.
 * @param lengthKm - How much of it to keep.
 * @returns The polyline's first `lengthKm`.
 */
export const sliceAlong = (coordinates: readonly LngLat[], distances: readonly number[], lengthKm: number): LngLat[] => {
  const kept = coordinates.slice(0, 1);
  // Within bounds: the loop's, and `distances` has one entry per coordinate.
  for (let index = 1; index < coordinates.length; index++) {
    const point = coordinates[index]!;
    const pointKm = distances[index]!;
    if (pointKm <= lengthKm) {
      kept.push(point);
      continue;
    }
    const previousKm = distances[index - 1]!;
    const fraction = (lengthKm - previousKm) / (pointKm - previousKm);
    if (fraction > 0) kept.push(interpolate(coordinates[index - 1]!, point, fraction));
    break;
  }
  return kept;
};

/**
 * The point a distance along a polyline (the last of `sliceAlong`'s): its first point at 0 or before,
 * its last at its length or past it.
 *
 * @param coordinates - The polyline.
 * @param distances - Its `cumulativeDistances`.
 * @param km - How far along.
 * @returns The point.
 */
export const pointAt = (coordinates: readonly LngLat[], distances: readonly number[], km: number): LngLat =>
  required(sliceAlong(coordinates, distances, km).at(-1), 'a point of the polyline');

/**
 * The first stretch of a polyline from either of its ends, ending on an interpolated point (`sliceAlong`).
 *
 * @param polyline - The polyline, measured both ways.
 * @param fromStart - From its first point; else from its last, its points in reverse.
 * @param lengthKm - How much of it to keep.
 * @returns The stretch's points, from the end it is taken from.
 */
export const sliceFrom = (polyline: MeasuredPolyline, fromStart: boolean, lengthKm: number): LngLat[] =>
  fromStart ? sliceAlong(polyline.coordinates, polyline.distances, lengthKm) : sliceAlong(polyline.reversedCoordinates, polyline.reversedDistances, lengthKm);

/**
 * The point a distance along a polyline from either of its ends (`pointAt`): the end it is taken from,
 * at 0 or before; the other, at its length or past it.
 *
 * @param polyline - The polyline, measured both ways.
 * @param fromStart - From its first point; else from its last.
 * @param km - How far along.
 * @returns The point.
 */
export const pointFrom = (polyline: MeasuredPolyline, fromStart: boolean, km: number): LngLat =>
  fromStart ? pointAt(polyline.coordinates, polyline.distances, km) : pointAt(polyline.reversedCoordinates, polyline.reversedDistances, km);

/**
 * The bounding box of some points.
 *
 * @param points - The points.
 * @returns South-west and north-east corners, or `null` without points.
 */
export const boundsOf = (points: Iterable<LngLat>): Bounds | null => {
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const [longitude, latitude] of points) {
    west = Math.min(west, longitude);
    south = Math.min(south, latitude);
    east = Math.max(east, longitude);
    north = Math.max(north, latitude);
  }
  return west === Infinity
    ? null
    : [
        [west, south],
        [east, north],
      ];
};

/**
 * Web Mercator's y of a latitude: the map's own vertical scale.
 *
 * @param latitude - Degrees.
 * @returns Its y.
 */
export const mercatorY = (latitude: number): number => Math.log(Math.tan(Math.PI / 4 + (latitude * RADIANS_PER_DEGREE) / 2));

/**
 * The latitude of a Web Mercator y: `mercatorY` undone.
 *
 * @param y - A y.
 * @returns Degrees.
 */
export const latitudeOf = (y: number): number => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) / RADIANS_PER_DEGREE;
