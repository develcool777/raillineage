import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import type { CityIndex } from '../../../src/format/cities.types';
import { cityIndexSchema, parseCityIndex } from '../../../src/validation/cities.schema';
import { cityEntry, twoCities } from '../../support/factories/storedFiles.utils';

/**
 * The problems the validator reports.
 *
 * @param input - A list of cities.
 * @returns Each problem's message; none for a valid one.
 */
const problemsOf = (input: unknown): string[] => {
  try {
    parseCityIndex(input);
    return [];
  } catch (error) {
    return (error as { issues: { message: string }[] }).issues.map(issue => issue.message);
  }
};

describe('CitiesSchema', () => {
  test('takes cities summed up, built or only planned, in the order given', () => {
    expect(problemsOf(twoCities())).toEqual([]);
    expect(Object.keys(parseCityIndex(twoCities()))).toEqual(['north-town', 'south-town']);
  });

  test("refuses a misspelt key, a count that is not a whole number, and an id that is not a folder's", () => {
    expect(problemsOf({ 'north-town': { ...cityEntry(), statons: 9 } })).toEqual([expect.stringMatching(/unrecognized key.*statons/i)]);
    expect(problemsOf({ 'north-town': { ...cityEntry(), lines: 1.5 } })).toHaveLength(1);
    expect(() => parseCityIndex({ 'North Town': cityEntry() })).toThrow("expected a city's id: lower-case letters, digits and dashes");
  });

  test("is the format's type, key for key: neither the shape nor the type has a key the other lacks", () => {
    expectTypeOf<z.output<typeof cityIndexSchema>>().toEqualTypeOf<CityIndex>();
  });
});
