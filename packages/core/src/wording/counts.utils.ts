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
 * @returns "station", or "stations".
 */
export const pluralOf = (count: number, noun: string): string => `${noun}${Math.round(count) === 1 ? '' : 's'}`;

/**
 * A count of something, the noun in the plural but for one.
 *
 * @param count - How many.
 * @param noun - What, in the singular.
 * @returns "1 line", "12 lines", "1,284 stations".
 */
export const counted = (count: number, noun: string): string => `${formatNumber(count)} ${pluralOf(count, noun)}`;
