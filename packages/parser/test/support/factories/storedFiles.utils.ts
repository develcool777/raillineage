import type { LngLat } from '@raillineage/utils/geometry.types';
import type { CityBoundary } from '../../../src/format/boundary.types';
import type { CityList } from '../../../src/format/cities.types';

/**
 * A closed square ring.
 *
 * @param west - Its west edge.
 * @param south - Its south edge.
 * @param size - Its side, degrees.
 * @returns The ring.
 */
export const squareRing = (west: number, south: number, size: number): LngLat[] => [
  [west, south],
  [west + size, south],
  [west + size, south + size],
  [west, south + size],
  [west, south],
];

/**
 * An outline: a city 10° a side with a 2° hole, and an island apart from it.
 *
 * @returns The outline.
 */
export const islandOutline = (): CityBoundary => ({
  name: 'Test',
  source: '© OpenStreetMap contributors, relation 42',
  polygons: [[squareRing(0, 0, 10), squareRing(4, 4, 2)], [squareRing(20, 0, 1)]],
});

/**
 * A list of cities: two in one country, then one in another.
 *
 * @returns The list.
 */
export const threeCities = (): CityList => ({ testland: ['north-town', 'south-town'], 'south-testland': ['east-town'] });
