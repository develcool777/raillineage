import type { ReachBand } from '@raillineage/engine/facts.types';
import { DAY_MS } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { counted } from './counts.utils';

/**
 * Whole calendar months from one day to another: a month passed once the day of the month comes round.
 *
 * @param from - The first day.
 * @param until - The last.
 * @returns How many, rounded down.
 */
const monthsBetween = (from: number, until: number): number => {
  const start = new Date(from);
  const end = new Date(until);
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months;
};

/** How long a spell lasts, in days, at least, to be said in weeks. */
const WEEKS_FROM_DAYS = 14;

/** How long a spell lasts, in days, at least, to be said in months. */
const MONTHS_FROM_DAYS = 13 * 7;

/** How long a spell lasts, in months, to be said in years. */
const YEARS_FROM_MONTHS = 24;

/**
 * Whether a span is long enough to be said in years: two years of whole calendar months, as
 * `durationSaid` counts them.
 *
 * @param from - Its first day.
 * @param until - The day it ends.
 * @returns Whether it is said in years.
 */
export const saidInYears = (from: number, until: number): boolean => monthsBetween(from, until) >= YEARS_FROM_MONTHS;

/**
 * How long something lasted, from its exact days: in days under two weeks, in weeks under 13, in
 * months under two years, then in years to the half; each rounded down, never up into the next unit.
 *
 * @param from - Its first day.
 * @param until - The day it ended.
 * @returns "9 days", "9 weeks", "6 months", "2½ years".
 */
export const durationSaid = (from: number, until: number): string => {
  const days = Math.floor((until - from) / DAY_MS);
  if (days < WEEKS_FROM_DAYS) return counted(Math.max(1, days), 'day');
  if (days < MONTHS_FROM_DAYS) return counted(Math.floor(days / 7), 'week');
  const months = monthsBetween(from, until);
  if (!saidInYears(from, until)) return counted(months, 'month');
  const halves = Math.floor(months / 6);
  return `${Math.floor(halves / 2)}${halves % 2 === 1 ? '½' : ''} years`;
};

/**
 * How long what is back was closed, as its return says it.
 *
 * @param since - The day it closed.
 * @param back - The day it is back; `null` for a return nobody has dated, which a plan plays.
 * @returns "after 17 months"; `null` for a return nobody has dated.
 */
export const closedForSaid = (since: number, back: number | null): string | null => (back === null ? null : `after ${durationSaid(since, back)}`);

/**
 * A time in minutes, read as a person would say it.
 *
 * @param minutes - The time.
 * @returns "45 min", "1 h", "1 h 52 min".
 */
export const formatMinutes = (minutes: number): string => {
  const rounded = Math.round(minutes);
  if (rounded < 60) return `${rounded} min`;
  const rest = rounded % 60;
  return rest === 0 ? `${rounded / 60} h` : `${Math.floor(rounded / 60)} h ${rest} min`;
};

/**
 * A band of a reach, said: the minutes it spans, from where the band before it ends, the first from
 * none; the last, which has no end, as past where the one before it ends, an hour in words.
 *
 * @param bands - The reach's bands, soonest first (`ReachInfo.bands`).
 * @param position - The band's place among them.
 * @returns "Under 15 min", "15–30 min", "45–60 min", "Over an hour".
 */
export const reachBandSaid = (bands: readonly ReachBand[], position: number): string => {
  const { upTo } = required(bands[position], `reach band ${position}`);
  const from = bands[position - 1]?.upTo ?? 0;
  if (upTo === null) return `Over ${from === 60 ? 'an hour' : formatMinutes(from)}`;
  return from === 0 ? `Under ${upTo} min` : `${from}–${upTo} min`;
};
