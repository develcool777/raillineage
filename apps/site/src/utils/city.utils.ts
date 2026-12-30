import type { ListedCity } from '@raillineage/core/cities.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import { fetchBoundary } from '@raillineage/parser/served.utils';
import { required } from '@raillineage/utils/required.utils';
import { LISTED_CITIES } from 'virtual:cities';

/**
 * Whether a city has a dataset: what a city page's address must name.
 *
 * @param city - A route parameter or query value.
 * @returns True for a city in the list of cities.
 */
export const isCity = (city: unknown): city is string => LISTED_CITIES.some(listed => listed.id === city);

/**
 * A city's name for display.
 *
 * @param city - A city id.
 * @returns Its name, as the list of cities gives it, or the id of a city it does not list.
 */
export const cityNameOf = (city: string): string => LISTED_CITIES.find(listed => listed.id === city)?.name ?? city;

/**
 * A city's overview, as the site publishes it: with a slash, as every page.
 *
 * @param city - A city id.
 * @returns Its path: `/<city>/overview/`.
 */
export const overviewPathOf = (city: string): string => `/${city}/overview/`;

/**
 * A city's summary, as the site was built: its lines, stations, plans, when it began.
 *
 * @param city - A city in the list of cities, by its id.
 * @returns It, as the list of cities sums it up.
 * @throws {Error} If it is not listed.
 */
export const citySummaryOf = (city: string): ListedCity =>
  required(
    LISTED_CITIES.find(listed => listed.id === city),
    `${city} in the list of cities`,
  );

/**
 * A city's outline, fetched for whoever asked for it, and handed over only if that is still what they
 * ask: one that comes once another city is open is dropped, as that city fetches its own.
 *
 * @param url - Where it is served: the base URL, then the parser's `servedAddressOf`.
 * @param asked - Where the outline is wanted now, as the answer comes.
 * @param take - What is done with the outline, or `null` where there is none.
 */
export const fetchAskedBoundary = async (url: string, asked: () => string | null, take: (outline: CityBoundary | null) => void): Promise<void> => {
  const outline = await fetchBoundary(url);
  if (asked() === url) take(outline);
};
