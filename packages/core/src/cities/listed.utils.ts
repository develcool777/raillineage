import { required } from '@raillineage/utils/required.utils';
import type { ListedCity } from './cities.types';
import { LISTED_CITIES } from './listed.constants';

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
 * A city's summary, as the app was built: its lines, stations, plans, when it began.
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
