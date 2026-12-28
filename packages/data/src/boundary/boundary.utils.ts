import { NetworkFacts } from '@raillineage/network/facts.service';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { StoredCity } from '@raillineage/parser/files.types';
import { readBoundary, readNetwork, writeBoundary } from '@raillineage/parser/stored.utils';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Report } from '../city.types.ts';
import { citiesNamed } from '../city.utils.ts';
import { BOUNDARY_DECIMALS, MIN_STATIONS_HELD, NOMINATIM_LOOKUP, NOMINATIM_PAUSE_MS, SIMPLIFY_DEGREES, USER_AGENT } from './boundary.constants.ts';
import type { BoundaryArgs, NominatimPlace, OutlineGeometry } from './boundary.types.ts';

/**
 * The OpenStreetMap relation an outline was taken from, as its source names it.
 *
 * @param boundary - The outline.
 * @returns The relation's id, or `null` if the source names none.
 */
export const relationOf = (boundary: Pick<CityBoundary, 'source'>): number | null => {
  const match = /relation (\d+)/.exec(boundary.source);
  return match ? Number(match[1]) : null;
};

/**
 * Where Nominatim gives a relation's outline, simplified, with its names.
 *
 * @param relation - The relation's id.
 * @returns The URL.
 */
export const lookupUrlOf = (relation: number): string =>
  `${NOMINATIM_LOOKUP}?osm_ids=R${relation}&format=json&polygon_geojson=1&polygon_threshold=${SIMPLIFY_DEGREES}&namedetails=1`;

/**
 * A coordinate kept to about a metre.
 *
 * @param value - Degrees.
 * @returns The same, rounded.
 */
const round = (value: number): number => Math.round(value * 10 ** BOUNDARY_DECIMALS) / 10 ** BOUNDARY_DECIMALS;

/**
 * A city's outline from what Nominatim gave for its relation.
 *
 * @param place - Nominatim's answer.
 * @param name - What to call the outline; its English name, else its own, if left out.
 * @returns The outline, its coordinates rounded, its source the relation.
 * @throws {Error} If the relation has no area: a line or a point.
 */
export const boundaryOf = (place: NominatimPlace, name?: string): CityBoundary => {
  const geometry = place.geojson;
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')
    throw new Error(`relation ${place.osm_id} is a ${geometry.type}, not an area: look for the city's administrative boundary`);
  const outline = geometry as OutlineGeometry;
  const polygons = outline.type === 'Polygon' ? [outline.coordinates] : outline.coordinates;
  return {
    name: name ?? place.namedetails?.['name:en'] ?? place.name,
    source: `© OpenStreetMap contributors, relation ${place.osm_id}`,
    polygons: polygons.map(polygon => polygon.map(ring => ring.map(([longitude, latitude]) => [round(longitude), round(latitude)]))),
  };
};

/**
 * What a command was asked for: every city, a city, or a city and its relation.
 *
 * @param args - Its arguments.
 * @returns The city and relation.
 * @throws {Error} For a relation that is not a whole number above 0, or more than two arguments.
 */
export const boundaryArgsOf = (args: string[]): BoundaryArgs => {
  const [city, relationText, ...rest] = args;
  if (rest.length > 0) throw new Error('more arguments than a city and its relation');
  if (relationText === undefined) return { city, relation: null };
  const relation = Number(relationText);
  if (!Number.isSafeInteger(relation) || relation <= 0) throw new Error(`a relation is a whole number above 0, not ${relationText}`);
  return { city, relation };
};

/**
 * Fetches one city's outline from Nominatim and writes it beside its network, if it is the city's and the
 * parser takes it.
 *
 * @param city - The city.
 * @param relationGiven - The relation to fetch it from; `null` for the one its outline names.
 * @param report - Says what became of it.
 * @throws {Error} If it is not written: no relation, Nominatim's answer, the parser, or an outline that is not the city's.
 */
export const fetchBoundary = async (city: StoredCity, relationGiven: number | null, report: Report): Promise<void> => {
  const kept = readBoundary(city);
  const relation = relationGiven ?? (kept ? relationOf(kept) : null);
  if (relation === null) throw new Error(`${city.id} has no outline yet: give its relation`);
  const response = await fetch(lookupUrlOf(relation), { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error(`relation ${relation} not fetched: Nominatim answered ${response.status}`);
  const [place] = (await response.json()) as NominatimPlace[];
  if (!place) throw new Error(`relation ${relation} not found on OpenStreetMap`);
  // A name chosen by hand (Greater London) stays while the relation does.
  const boundary = boundaryOf(place, kept && relationOf(kept) === relation ? kept.name : undefined);
  const held = NetworkFacts.create(readNetwork(city)).coverage(boundary).stationsHeld();
  if (held <= MIN_STATIONS_HELD) throw new Error(`relation ${relation} holds ${Math.round(held * 100)}% of the city's stations: is it the city's own?`);
  const changed = writeBoundary(city, boundary);
  const points = boundary.polygons.flat(2 /* a polygon's rings, a ring's points */).length;
  report(
    `${city.id}: ${boundary.name}, relation ${relation}, ${points} points, ${Math.round(held * 100)}% of its stations, ${changed ? 'written' : 'unchanged'}`,
  );
};

/**
 * Fetches cities' outlines from OpenStreetMap through Nominatim, simplified, and writes each beside its
 * city's network: only one the parser takes and that holds most of the city's stations, so a wrong
 * relation changes nothing. A city that fails is said and passed over; the rest are fetched.
 *
 * @param cityId - The city's id; none for every city.
 * @param relation - The relation to fetch it from; `null` for the one each outline names.
 * @param report - Says what became of each.
 * @throws {Error} For no such city, a relation without one, or naming the cities not written.
 */
export const fetchBoundaries = async (cityId: string | undefined, relation: number | null, report: Report): Promise<void> => {
  if (relation !== null && cityId === undefined) throw new Error('a relation is of one city: name it');
  const chosen = citiesNamed(cityId);
  const failed: string[] = [];
  for (const [position, city] of chosen.entries()) {
    // Nominatim's usage policy: a request a second at most.
    if (position > 0) await sleep(NOMINATIM_PAUSE_MS);
    try {
      await fetchBoundary(city, relation, report);
    } catch (error) {
      report(`${city.id}: not written: ${error instanceof Error ? error.message : String(error)}`);
      failed.push(city.id);
    }
  }
  if (failed.length > 0) throw new Error(`outlines not written: ${failed.join(', ')}`);
};
