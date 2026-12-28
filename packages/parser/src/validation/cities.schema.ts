import { z } from 'zod';
import type { CityIndex } from '../format/cities.types';

/** A count: a whole number, none at least. */
const count = z.int().nonnegative();

/** One city, as the list sums it up. */
const entry = z.strictObject({
  name: z.string().min(1),
  country: z.string().min(1),
  networks: z.array(z.string().min(1)),
  openedYear: z.int().nullable(),
  planOnly: z.boolean(),
  plans: count,
  lines: count,
  stations: count,
});

/**
 * Every city, by its folder's name, in the order the list shows them. It is exactly `CityIndex`, its test
 * tying the two so neither has a key the other lacks, and it refuses a key it does not know.
 */
export const cityIndexSchema = z.record(z.string().regex(/^[a-z][a-z0-9-]*$/, "expected a city's id: lower-case letters, digits and dashes"), entry);

/**
 * Validates the list of cities.
 *
 * @param input - A parsed list of cities.
 * @returns The list, typed.
 * @throws {z.ZodError} With every problem listed.
 */
export const parseCityIndex = (input: unknown): CityIndex => cityIndexSchema.parse(input);
