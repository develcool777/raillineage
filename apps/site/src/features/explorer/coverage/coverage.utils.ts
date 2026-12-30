import { COVERAGE_DISTANCES } from '@raillineage/engine/coverage.constants';
import type { CoverageDistance } from '@raillineage/engine/facts.types';

/**
 * A distance coverage may count within, from what a link or a switch gives: one of its own, or none.
 *
 * @param value - "400", 1200…
 * @returns The distance, or nothing for anything else.
 */
export const coverageDistanceOf = (value: string | number | undefined): CoverageDistance | undefined =>
  COVERAGE_DISTANCES.find(metres => String(metres) === String(value));
