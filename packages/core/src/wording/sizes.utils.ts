import type { CoverageBand, NetworkStats, PlanFacts } from '@raillineage/engine/facts.types';
import { required } from '@raillineage/utils/required.utils';
import { counted, formatNumber } from './counts.utils';

// How big something is, said: a walk, a length of track, an area, a network, what a plan adds.

/**
 * A walk's distance in the unit it is said in: metres under a kilometre, kilometres from one.
 *
 * @param metres - The distance.
 * @returns The number, and its unit.
 */
const walkOf = (metres: number): { value: number; unit: 'm' | 'km' } => (metres < 1000 ? { value: metres, unit: 'm' } : { value: metres / 1000, unit: 'km' });

/**
 * A walk from a station, as the coverage's switch, sentences and bands say it.
 *
 * @param metres - The distance.
 * @returns "400 m", "1.2 km".
 */
export const formatWalk = (metres: number): string => {
  const { value, unit } = walkOf(metres);
  return `${value} ${unit}`;
};

/**
 * A band of coverage, said: the walk it spans, from where the band before it ends, the first from none;
 * its unit once where both ends share it, each end's own where they do not.
 *
 * @param bands - The coverage's bands, nearest first (`CoverageInfo.bands`).
 * @param position - The band's place among them.
 * @returns "Under 400 m", "400–800 m", "800 m – 1.2 km", "1.2–1.6 km".
 */
export const coverageBandSaid = (bands: readonly CoverageBand[], position: number): string => {
  const { upTo } = required(bands[position], `coverage band ${position}`);
  const from = bands[position - 1]?.upTo;
  if (from === undefined) return `Under ${formatWalk(upTo)}`;
  const start = walkOf(from);
  return start.unit === walkOf(upTo).unit ? `${start.value}–${formatWalk(upTo)}` : `${formatWalk(from)} – ${formatWalk(upTo)}`;
};

/**
 * A length of track, whole kilometres, thousands marked.
 *
 * @param km - The length.
 * @returns "12 km", "1,102 km".
 */
export const formatKm = (km: number): string => `${formatNumber(km)} km`;

/**
 * An area as a person would read it: to a tenth under 10 km², whole from there, rounded to its tenth
 * first, as a share is (`shareNumberOf`).
 *
 * @param km2 - The area, km².
 * @returns "3.4 km²", "1,572 km²"; "10 km²" for 9.96 km².
 */
export const formatArea = (km2: number): string => {
  const tenths = Math.round(km2 * 10);
  return tenths < 100 ? `${(tenths / 10).toFixed(1)} km²` : `${formatNumber(km2)} km²`;
};

/**
 * One measure of a network, as the pages write it, each by its own word.
 *
 * @param value - Its value.
 * @param stat - Which measure.
 * @returns "1,284 stations", "745 km", "18 lines"; one of each in the singular.
 */
export const formatStat = (value: number, stat: keyof NetworkStats): string => {
  switch (stat) {
    case 'stations': {
      return counted(value, 'station');
    }
    case 'km': {
      return formatKm(value);
    }
    case 'lines': {
      return counted(value, 'line');
    }
  }
};

/**
 * A network's size, in a line.
 *
 * @param stats - Its stations, track and lines.
 * @param short - For a narrow screen: the stations abbreviated, the lines left out.
 * @returns "384 stations · 745 km · 20 lines", or "384 st. · 745 km".
 */
export const formatStats = (stats: NetworkStats, short = false): string => {
  if (short) return `${formatNumber(stats.stations)} st. · ${formatKm(stats.km)}`;
  return [formatStat(stats.stations, 'stations'), formatKm(stats.km), formatStat(stats.lines, 'lines')].join(' · ');
};

/**
 * What a plan adds, in a line, leaving out what it adds none of.
 *
 * @param facts - Its new stations, and its new track, km (`PlanFacts`).
 * @returns "adds 4 stations · 6 km", "adds 6 km"; empty if it adds neither.
 */
export const formatPlanFacts = ({ stations, km }: Pick<PlanFacts, 'stations' | 'km'>): string => {
  const adds = [...(stations > 0 ? [counted(stations, 'station')] : []), ...(Math.round(km) > 0 ? [formatKm(km)] : [])];
  return adds.length > 0 ? `adds ${adds.join(' · ')}` : '';
};
