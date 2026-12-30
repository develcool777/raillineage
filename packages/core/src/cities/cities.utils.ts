import { counted } from '../wording/counts.utils';
import type { CityMenuItem, ListedCity } from './cities.types';

/**
 * Cities by country, in their list's order: each country where its first city comes, its cities in theirs.
 *
 * @param cities - The cities, each with its country.
 * @returns Each country with its cities.
 */
export const citiesByCountry = <City extends { country: string }>(cities: readonly City[]): { country: string; cities: City[] }[] => {
  const countries: { country: string; cities: City[] }[] = [];
  for (const city of cities) {
    const group = countries.find(entry => entry.country === city.country);
    if (group) group.cities.push(city);
    else countries.push({ country: city.country, cities: [city] });
  }
  return countries;
};

/**
 * The city menu: each country a group headed by its name, each city with what its lines run as below its
 * name and how many there are.
 *
 * @param cities - The cities listed, in their order.
 * @returns Groups of items, as `USelectMenu` takes them: a label, then the cities.
 */
export const cityMenuOf = (cities: readonly ListedCity[]): CityMenuItem[][] =>
  citiesByCountry(cities).map(({ country, cities: listed }) => [
    { type: 'label', label: country },
    ...listed.map(city => ({
      label: city.name,
      value: city.id,
      description: city.planOnly ? 'A plan, never built' : city.networks.join(' · '),
      lines: counted(city.lines, 'line'),
    })),
  ]);
