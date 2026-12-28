import { yearOf } from '@raillineage/utils/date.utils';
import { MONTH_NAMES } from './dates.constants';

/**
 * The day of a timestamp, and its month, in UTC, as people write them: a date but for its year.
 *
 * @param timestamp - Milliseconds since the epoch.
 * @returns "20 August".
 */
export const dayMonthOf = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getUTCDate()} ${MONTH_NAMES[date.getUTCMonth()] ?? ''}`;
};

/**
 * The month of a timestamp, and its year, in UTC, as people write them.
 *
 * @param timestamp - Milliseconds since the epoch.
 * @returns "August 2006".
 */
export const monthYearOf = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${MONTH_NAMES[date.getUTCMonth()] ?? ''} ${date.getUTCFullYear()}`;
};

/**
 * A day as people write it.
 *
 * @param time - A timestamp.
 * @returns "1 December 1968".
 */
export const formatDay = (time: number): string => `${dayMonthOf(time)} ${yearOf(time)}`;

/**
 * Two days as people write a span between them: the year once where they share it.
 *
 * @param from - The first day, a timestamp.
 * @param until - The last, a timestamp.
 * @returns "12 June – 20 August 2006", or "7 November 2020 – 14 May 2022".
 */
export const formatDays = (from: number, until: number): string =>
  `${yearOf(from) === yearOf(until) ? dayMonthOf(from) : formatDay(from)} – ${formatDay(until)}`;
