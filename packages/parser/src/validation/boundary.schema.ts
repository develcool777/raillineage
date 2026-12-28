import { z } from 'zod';
import type { CityBoundary } from '../format/boundary.types';
import { lngLat } from './shape.schema.ts';

/** A closed ring: three corners at least, its last point its first. */
const ring = z
  .array(lngLat)
  .min(4)
  .refine(points => points[0]?.[0] === points.at(-1)?.[0] && points[0]?.[1] === points.at(-1)?.[1], 'expected a closed ring: its last point its first');

/**
 * An outline: its name, where it came from, and its polygons. It is exactly `CityBoundary`, its test tying
 * the two so neither has a key the other lacks, and it refuses a key it does not know.
 */
export const boundarySchema = z.strictObject({
  name: z.string().min(1),
  source: z.string().min(1),
  polygons: z.array(z.array(ring).min(1)).min(1),
});

/**
 * Validates a city's outline.
 *
 * @param input - A parsed boundary JSON.
 * @returns The outline, typed.
 * @throws {z.ZodError} With every problem listed.
 */
export const parseBoundary = (input: unknown): CityBoundary => boundarySchema.parse(input);
