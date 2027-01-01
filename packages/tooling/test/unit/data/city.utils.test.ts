import { storedCities } from '@raillineage/parser/stored.utils';
import { describe, expect, test } from 'vitest';
import { citiesNamed } from '../../../src/data/city.utils.ts';

describe('CityUtils', () => {
  describe('citiesNamed', () => {
    test('gives every city for none named', () => {
      expect(citiesNamed(undefined)).toEqual(storedCities());
    });

    test('gives the city named, where it is kept', () => {
      expect(citiesNamed('kyiv')).toEqual([expect.objectContaining({ country: 'ukraine', id: 'kyiv' })]);
    });

    test('refuses a city it does not know', () => {
      expect(() => citiesNamed('atlantis')).toThrow('no city atlantis');
    });
  });
});
