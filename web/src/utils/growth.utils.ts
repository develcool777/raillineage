import type { NetworkStats, YearStats } from '@raillineage/engine/facts.types';

/**
 * One measure of the network, year by year.
 *
 * @param years - The network at the end of each year.
 * @param stat - Which measure.
 * @returns Each year with its value.
 */
export const growthSeries = (years: YearStats[], stat: keyof NetworkStats): { year: number; value: number }[] =>
  years.map(entry => ({ year: entry.year, value: entry[stat] }));
