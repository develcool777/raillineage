import { NetworkFacts } from '@raillineage/network/facts.service';
import { listedCities, readNetwork } from '@raillineage/parser/stored.utils';
import { describe, expect, test } from 'vitest';
import { CITIES } from '~/constants/city.constants';
import { citiesByCountry, cityMenu, cityNameOf, citySummaryOf, fetchAskedBoundary, isCity, overviewPathOf } from '~/utils/city.utils';

describe('CityUtils', () => {
  describe('isCity', () => {
    test('takes a city with a dataset, and nothing else', () => {
      expect(isCity('kyiv')).toBe(true);
      expect([isCity('atlantis'), isCity(''), isCity(undefined), isCity(['kyiv'])]).toEqual([false, false, false, false]);
    });
  });

  describe('citiesByCountry', () => {
    test('groups every city under its country, in menu order', () => {
      const groups = citiesByCountry();
      expect(groups.map(group => group.country)).toEqual(['United Kingdom', 'Ukraine', 'Czechia', 'Hungary', 'Latvia', 'Poland', 'Portugal', 'Slovakia']);
      expect(groups.flatMap(group => group.cities.map(city => city.value))).toContain('kyiv');
    });
  });

  describe('cityMenu', () => {
    test('heads each group with its country', () => {
      expect(cityMenu()[1]![0]).toEqual({ type: 'label', label: 'Ukraine' });
    });
  });

  describe('overviewPathOf', () => {
    test("publishes a city's overview under its page, with a slash", () => {
      expect(overviewPathOf('kyiv')).toBe('/kyiv/overview/');
    });
  });

  describe('cityNameOf', () => {
    test("gives a city's name as the menu does, or the id for a city it does not know", () => {
      expect(cityNameOf('tyne-and-wear')).toBe('Tyne and Wear');
      expect(cityNameOf('atlantis')).toBe('atlantis');
    });
  });

  describe('citySummaryOf', () => {
    test('gives a city as the list of cities sums it up', () => {
      expect(citySummaryOf('kyiv')).toMatchObject({ id: 'kyiv', name: 'Kyiv', country: 'Ukraine' });
    });

    test("sums up each city the site lists as its network does today, never as stored: the parser's list, in its order", () => {
      const listed = listedCities();
      expect(CITIES.map(city => city.value)).toEqual(listed.map(city => city.id));
      expect(listed.map(city => citySummaryOf(city.id))).toEqual(listed.map(city => ({ id: city.id, ...NetworkFacts.create(readNetwork(city)).summary() })));
    });

    test('refuses a city not in the list', () => {
      expect(() => citySummaryOf('atlantis')).toThrow('Missing atlantis in the list of cities');
    });
  });

  describe('fetchAskedBoundary', () => {
    const outline = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [] } };
    const url = `data:application/json,${encodeURIComponent(JSON.stringify(outline))}`;

    /**
     * What a store does with an outline, kept to look at.
     *
     * @returns What was taken, and how to take one.
     */
    const taker = () => {
      const taken: unknown[] = [];
      return {
        taken,
        take: (answer: unknown) => {
          taken.push(answer);
        },
      };
    };

    test('hands over the outline while it is still the one asked for, and says so of none', async () => {
      const { taken, take } = taker();
      await fetchAskedBoundary(url, () => url, take);
      await fetchAskedBoundary('data:application/json,nothing', () => 'data:application/json,nothing', take);
      expect(taken).toEqual([outline, null]);
    });

    test('drops an answer once another is asked for, or none is', async () => {
      const { taken, take } = taker();
      await fetchAskedBoundary(url, () => 'elsewhere', take);
      await fetchAskedBoundary(url, () => null, take);
      expect(taken).toEqual([]);
    });
  });
});
