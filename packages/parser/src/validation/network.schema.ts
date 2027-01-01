import type { City } from '../format/city.types';
import { cityOf } from '../normalise/city.utils.ts';
import { checkCity, checkSegmentIds } from './checks.utils.ts';
import { checkPlans } from './plans.utils.ts';
import { networkShape } from './shape.schema.ts';

/**
 * The network's shape, plus its segments' ids, and the references between its parts and its plans', checked on
 * it made a city: even where a value is malformed (a date, a colour), so one read lists every problem; not
 * where a part is missing or of the wrong kind, which Zod stops at.
 */
const networkSchema = networkShape.superRefine((network, context) => {
  const city = cityOf(network);
  const problem = (message: string) => context.addIssue({ code: 'custom', message });
  checkSegmentIds(network, problem);
  checkCity(city, problem);
  checkPlans(city, problem);
});

/**
 * Validates a city's network, and makes it a city (`cityOf`): its shape, its segments' ids, the references
 * between its parts and its plans', and its dates.
 *
 * @param input - A parsed network JSON.
 * @returns The city.
 * @throws Zod's error, with every problem listed.
 */
export const parseCity = (input: unknown): City => cityOf(networkSchema.parse(input));
