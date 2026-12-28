import type { LngLat } from '@raillineage/utils/geometry.types';
import type { CityBoundary } from '../../../src/format/boundary.types';
import type { CityIndex, CityIndexEntry } from '../../../src/format/cities.types';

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
 * A city as the list of cities sums it up: one with a metro.
 *
 * @returns The entry.
 */
export const cityEntry = (): CityIndexEntry => ({
  name: 'North Town',
  country: 'Testland',
  networks: ['Metro'],
  openedYear: 1900,
  planOnly: false,
  plans: 1,
  lines: 2,
  stations: 9,
});

/**
 * A list of cities: two in one country, one built and one only planned.
 *
 * @returns The list.
 */
export const twoCities = (): CityIndex => ({
  'north-town': cityEntry(),
  'south-town': { ...cityEntry(), name: 'South Town', openedYear: null, planOnly: true, lines: 1, stations: 4 },
});
