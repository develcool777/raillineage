import { z } from 'zod';
import type { CityList } from '../format/cities.types';

/** A folder's name among the data: lower-case letters, digits and dashes, a letter first. */
const FOLDER = /^[a-z][a-z0-9-]*$/;

/**
 * The list of cities: each country's folder, in the menu's order, with its cities' ids, in theirs; a country with one
 * city at least, and no city listed twice. It is exactly `CityList`, its test tying the two.
 */
export const cityListSchema = z
  .record(
    z.string().regex(FOLDER, "expected a country's folder: lower-case letters, digits and dashes"),
    z.array(z.string().regex(FOLDER, "expected a city's id: lower-case letters, digits and dashes")).min(1, 'expected a city in each country listed'),
  )
  .superRefine((list, context) => {
    const ids = Object.values(list).flat();
    for (const [index, id] of ids.entries()) if (ids.indexOf(id) !== index) context.addIssue({ code: 'custom', message: `${id} is listed twice` });
  });

/**
 * Validates the list of cities.
 *
 * @param input - A parsed list of cities.
 * @returns The list, typed.
 * @throws {z.ZodError} With every problem listed.
 */
export const parseCityList = (input: unknown): CityList => cityListSchema.parse(input);
