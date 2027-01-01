import { describe, expect, test } from 'vitest';
import type { ListedCity } from '../../../src/cities/cities.types';
import { citiesByCountry, cityMenuOf } from '../../../src/cities/cities.utils';

/**
 * A city as the site lists it, its network summed up.
 *
 * @param id - Its id, its name the same in capitals.
 * @param country - Its country.
 * @param summary - What its network has, where it differs from one line, built.
 * @returns It.
 */
const listed = (id: string, country: string, summary: Partial<ListedCity> = {}): ListedCity => ({
  id,
  name: id.toUpperCase(),
  country,
  networks: ['Metro'],
  openedYear: 1990,
  planOnly: false,
  plans: 0,
  lines: 1,
  stations: 5,
  ...summary,
});

describe('CitiesUtils', () => {
  describe('citiesByCountry', () => {
    test('groups the cities under their countries, each country where its first city comes, its cities in their order', () => {
      const cities = [listed('a', 'North'), listed('b', 'South'), listed('c', 'North')];
      expect(citiesByCountry(cities).map(({ country, cities: group }) => [country, group.map(city => city.id)])).toEqual([
        ['North', ['a', 'c']],
        ['South', ['b']],
      ]);
      expect(citiesByCountry([])).toEqual([]);
    });
  });

  describe('cityMenuOf', () => {
    test('heads each country with its name, and gives each city its name, its id, its networks and its lines counted', () => {
      const cities = [listed('a', 'North', { networks: ['Metro', 'Tram'], lines: 3 }), listed('b', 'South')];
      expect(cityMenuOf(cities)).toEqual([
        [
          { type: 'label', label: 'North' },
          { label: 'A', value: 'a', description: 'Metro · Tram', lines: '3 lines' },
        ],
        [
          { type: 'label', label: 'South' },
          { label: 'B', value: 'b', description: 'Metro', lines: '1 line' },
        ],
      ]);
    });

    test('says of a city never built that it is a plan, its lines its plan’s', () => {
      expect(cityMenuOf([listed('a', 'North', { planOnly: true, networks: [], lines: 2 })])[0]![1]).toEqual({
        label: 'A',
        value: 'a',
        description: 'A plan, never built',
        lines: '2 lines',
      });
    });
  });
});
