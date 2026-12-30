import { describe, expect, test } from 'vitest';
import { LISTED_CITIES } from '../../../src/cities/listed.constants';
import { cityNameOf, citySummaryOf, isCity } from '../../../src/cities/listed.utils';

describe('ListedUtils', () => {
  describe('isCity', () => {
    test('takes a city the list has, and nothing else', () => {
      expect(LISTED_CITIES.filter(city => !isCity(city.id))).toEqual([]);
      expect([isCity('nowhere'), isCity(''), isCity(undefined), isCity(LISTED_CITIES.map(city => city.id))]).toEqual([false, false, false, false]);
    });
  });

  describe('cityNameOf', () => {
    test("gives a city's name as the list has it, or the id of a city it does not list", () => {
      expect(LISTED_CITIES.map(city => cityNameOf(city.id))).toEqual(LISTED_CITIES.map(city => city.name));
      expect(cityNameOf('nowhere')).toBe('nowhere');
    });
  });

  describe('citySummaryOf', () => {
    test('gives a city as the list sums it up', () => {
      expect(LISTED_CITIES.map(city => citySummaryOf(city.id))).toEqual(LISTED_CITIES);
    });

    test('refuses a city not in the list', () => {
      expect(() => citySummaryOf('nowhere')).toThrow('Missing nowhere in the list of cities');
    });
  });
});
