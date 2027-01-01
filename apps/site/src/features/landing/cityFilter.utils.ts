import type { ListedCity } from '@raillineage/core/cities.types';
import type { CityFilter } from './cityFilter.types';

/**
 * Whether a city passes the landing page's search and filters.
 *
 * @param city - The city, summed up as the site was built.
 * @param filter - The search and filters.
 * @returns True to show its card.
 */
export const matchesFilter = (city: ListedCity, filter: CityFilter): boolean => {
  if (filter.country && city.country !== filter.country) return false;
  const wanted = filter.query.trim().toLowerCase();
  const names = [city.name, city.country, ...city.networks].map(name => name.toLowerCase());
  if (wanted && names.every(name => !name.includes(wanted))) return false;
  if (filter.kind === 'history' && city.planOnly) return false;
  if (filter.kind === 'never-built' && !city.planOnly) return false;
  return !filter.withPlans || city.plans > 0;
};

/** The filters as the page opens: every city shown. */
export const NO_FILTER: CityFilter = { query: '', country: '', kind: 'all', withPlans: false };

/**
 * Whether any filter narrows the list: a search, a country, a kind, or plans only.
 *
 * @param filter - The filters.
 * @returns True if some city could be left out.
 */
export const isFiltering = (filter: CityFilter): boolean => filter.query.trim() !== '' || filter.country !== '' || filter.kind !== 'all' || filter.withPlans;
