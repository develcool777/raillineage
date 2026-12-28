import { CITY_INDEX } from '@raillineage/parser/served.utils';

/**
 * The cities the site shows, in menu order (grouped by country, in the order the countries come): the
 * parser's list of cities (`CITY_INDEX`), as `pnpm data:summaries` writes it.
 */
export const CITIES = Object.entries(CITY_INDEX).map(([value, entry]) => ({ label: entry.name, value, country: entry.country }));
