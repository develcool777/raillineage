import { LISTED_CITIES } from 'virtual:cities';

/**
 * The cities the site shows, in menu order (grouped by country, in the order the countries come): the
 * parser's list of cities, each city's name and country its network's, as the site is built
 * (`modules/cities.ts`).
 */
export const CITIES = LISTED_CITIES.map(city => ({ label: city.name, value: city.id, country: city.country }));
