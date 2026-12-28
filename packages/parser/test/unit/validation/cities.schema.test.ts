import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import type { CityList } from '../../../src/format/cities.types';
import { cityListSchema, parseCityList } from '../../../src/validation/cities.schema';
import { threeCities } from '../../support/factories/storedFiles.utils';

/**
 * The problems the validator reports.
 *
 * @param input - A list of cities.
 * @returns Each problem's message; none for a valid one.
 */
const problemsOf = (input: unknown): string[] => {
  try {
    parseCityList(input);
    return [];
  } catch (error) {
    return (error as { issues: { message: string }[] }).issues.map(issue => issue.message);
  }
};

describe('CitiesSchema', () => {
  test('takes each country with its cities, in the order given', () => {
    expect(problemsOf(threeCities())).toEqual([]);
    expect(parseCityList(threeCities())).toEqual(threeCities());
    expect(Object.keys(parseCityList(threeCities()))).toEqual(['testland', 'south-testland']);
  });

  test("refuses a city's id or a country's folder that is not a folder's name", () => {
    expect(() => parseCityList({ testland: ['North Town'] })).toThrow("expected a city's id: lower-case letters, digits and dashes");
    expect(() => parseCityList({ Testland: ['north-town'] })).toThrow("expected a country's folder: lower-case letters, digits and dashes");
  });

  test('refuses a country listed with no city, and a city listed twice, in one country or two', () => {
    expect(problemsOf({ testland: [] })).toEqual(['expected a city in each country listed']);
    expect(problemsOf({ testland: ['north-town', 'north-town'] })).toEqual(['north-town is listed twice']);
    expect(problemsOf({ testland: ['north-town'], 'south-testland': ['north-town'] })).toEqual(['north-town is listed twice']);
  });

  test("is the format's type: neither the shape nor the type holds what the other does not", () => {
    expectTypeOf<z.output<typeof cityListSchema>>().toEqualTypeOf<CityList>();
  });
});
