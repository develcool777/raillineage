import type { WrittenNumber } from './counts.types';

/**
 * A number as the apps write it: whole, with thousands marked.
 *
 * @param value - The value.
 * @returns "1,284".
 */
export const formatNumber = (value: number): string => Math.round(value).toLocaleString('en-GB');

/**
 * A noun as a count of it reads.
 *
 * @param count - The count.
 * @param noun - The noun: "station".
 * @param plural - Its plural, where it is not the noun and an "s": "cities".
 * @returns "station", or "stations".
 */
export const pluralOf = (count: number, noun: string, plural = `${noun}s`): string => (Math.round(count) === 1 ? noun : plural);

/**
 * A count of something, the noun in the plural but for one.
 *
 * @param count - How many.
 * @param noun - What, in the singular.
 * @param plural - Its plural, where it is not the noun and an "s".
 * @returns "1 line", "12 lines", "1,284 stations", "3 cities".
 */
export const counted = (count: number, noun: string, plural?: string): string => `${formatNumber(count)} ${pluralOf(count, noun, plural)}`;

/**
 * A share as the apps write it, as a percentage: whole, or to a tenth while it is under 10.
 *
 * @param share - 0..1.
 * @returns Its digits and how many fall after the point: 34% as 34 and none, 4.2% as 42 and one; 9.96% as 10, whole.
 */
export const shareNumberOf = (share: number): WrittenNumber => {
  const tenths = Math.round(share * 1000);
  if (share === 0 || tenths >= 100) return { value: Math.round(share * 100), decimals: 0 };
  return { value: tenths, decimals: 1 };
};

/**
 * A share as a percentage, written as `shareNumberOf` gives it.
 *
 * @param share - 0..1.
 * @returns "34%", "4.2%", "0%"; "10%" for 9.96%.
 */
export const formatShare = (share: number): string => {
  const { value, decimals } = shareNumberOf(share);
  return `${(value / 10 ** decimals).toFixed(decimals)}%`;
};
