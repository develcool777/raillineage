import { MONTH_NAMES } from '@raillineage/core/dates.constants';
import { entriesOf, fromEntriesOf } from '@raillineage/utils/collection.utils';
import { DAY_MS } from '@raillineage/utils/date.utils';
import { BLUR_PER_DIGIT, COUNT_MS, LEAST_BLUR, MOST_BLUR, SHUTTER_MS } from '~/constants/count.constants';
import type { Count, Counting, DateParts, Reel, ReelMark, ReelNumber, WordReel } from '~/utils/count.types';
import { easedOut, fadedIn } from '~/utils/motion.utils';

/**
 * Where a number is as it counts: fast at first, slowing as it arrives, and stopping on a whole number,
 * never past it: a digit that swung past where it lands would read as a jump.
 *
 * @param from - What it counts from.
 * @param to - What it counts to.
 * @param elapsed - How long it has counted, ms.
 * @param lengthMs - How long it takes to arrive.
 * @returns Where it is.
 */
export const countedAt = (from: number, to: number, elapsed: number, lengthMs: number): number => {
  const target = Math.round(to);
  return elapsed >= lengthMs ? target : from + (target - from) * easedOut(fadedIn(elapsed, lengthMs));
};

/**
 * A number as it counts this frame, and as the shutter opened.
 *
 * @param from - What it counts from.
 * @param to - What it counts to.
 * @param elapsed - How long it has counted, ms.
 * @param lengthMs - How long it takes to arrive.
 * @returns The count.
 */
export const countOf = (from: number, to: number, elapsed: number, lengthMs: number = COUNT_MS): Count => ({
  now: countedAt(from, to, elapsed, lengthMs),
  before: countedAt(from, to, elapsed - SHUTTER_MS, lengthMs),
});

/**
 * A number resting on a value, as it is first told it: nothing to count from.
 *
 * @param value - The value.
 * @returns It, long landed.
 */
export const restingOn = (value: number): Counting => ({ from: Math.round(value), to: Math.round(value), startedAt: -Infinity });

/**
 * A number told a new value: it counts on from where it is, resting or partway to the last, and only
 * as the value changes the whole number it comes to.
 *
 * @param counting - How it counts now.
 * @param value - The new value.
 * @param time - The page's clock, ms.
 * @returns How it counts from now: the same, for the same whole number.
 */
export const countedOnTo = (counting: Counting, value: number, time: number): Counting => {
  const to = Math.round(value);
  if (to === counting.to) return counting;
  return { from: countedAt(counting.from, counting.to, time - counting.startedAt, COUNT_MS), to, startedAt: time };
};

/**
 * Numbers resting on their values, as they are first told them: nothing to count from.
 *
 * @param values - Each one's value.
 * @returns Each one, long landed.
 */
export const allRestingOn = <Part extends string>(values: Readonly<Record<Part, number>>): Readonly<Record<Part, Counting>> =>
  fromEntriesOf(entriesOf(values).map(([part, value]) => [part, restingOn(value)]));

/**
 * Numbers told new values together, a date's parts: each counts on from where it is to its own
 * (`countedOnTo`) on the one clock, so those that change start together and land together, and those
 * that do not rest.
 *
 * @param countings - How each counts now.
 * @param values - Each one's new value.
 * @param time - The page's clock, ms.
 * @returns How they count from now: the same, if none comes to another whole number.
 */
export const countingsOnTo = <Part extends string>(
  countings: Readonly<Record<Part, Counting>>,
  values: Readonly<Record<Part, number>>,
  time: number,
): Readonly<Record<Part, Counting>> => {
  const next = entriesOf(values).map(([part, value]) => [part, countedOnTo(countings[part], value, time)] as const);
  return next.every(([part, counting]) => counting === countings[part]) ? countings : fromEntriesOf(next);
};

/**
 * Numbers as they count this frame (`countOf`).
 *
 * @param countings - How each counts.
 * @param time - The page's clock, ms.
 * @returns Each one's count.
 */
export const countsOf = <Part extends string>(countings: Readonly<Record<Part, Counting>>, time: number): Readonly<Record<Part, Count>> =>
  fromEntriesOf(entriesOf(countings).map(([part, { from, to, startedAt }]) => [part, countOf(from, to, time - startedAt)]));

/**
 * Whether any of the numbers is still on its way, so another frame is wanted.
 *
 * @param countings - How each counts.
 * @param time - The page's clock, ms.
 * @returns `true` until the last has landed.
 */
export const stillCounting = <Part extends string>(countings: Readonly<Record<Part, Counting>>, time: number): boolean =>
  entriesOf(countings).some(([, { startedAt }]) => time - startedAt < COUNT_MS);

/**
 * A number on reels as it is read out: what it comes to, its thousands parted unless it is one, as a
 * year is, that leaves them whole.
 *
 * @param count - The number, as it counts.
 * @param shape - How it is written.
 * @param shape.decimals - How many of its last digits follow a point.
 * @param shape.grouped - Its thousands are parted.
 * @returns It, in words a screen reader says.
 */
export const spokenCount = (count: Count, { decimals, grouped }: { decimals: number; grouped: boolean }): string =>
  (Math.round(count.now) / 10 ** decimals).toLocaleString('en-GB', { useGrouping: grouped });

/**
 * A share as the site writes it, on reels or as text (`formatShare`): a whole percentage, or with one
 * decimal under 10.
 *
 * @param share - 0..1.
 * @returns Its digits, and how many follow the point.
 */
export const shareNumberOf = (share: number): ReelNumber => {
  // Rounded first, so 9.96% reads as 10%, not 10.0%.
  const tenths = Math.round(share * 1000);
  if (share === 0 || tenths >= 100) return { value: Math.round(share * 100), decimals: 0 };
  return { value: tenths, decimals: 1 };
};

/**
 * How blurred a reel is: by how far it turned as the shutter was open, never past the most, and sharp
 * under the least worth drawing.
 *
 * @param turned - How far it turned, in steps of its strip, either way.
 * @returns Its blur, as a share of its strip's height.
 */
const blurOf = (turned: number): number => {
  const blur = Math.min(MOST_BLUR, Math.abs(turned) * BLUR_PER_DIGIT);
  return blur < LEAST_BLUR ? 0 : blur;
};

/**
 * How far a reel has turned for a number, as an odometer's does: the last digit turns with the number,
 * and each one before it only as the digits after it go from all nines to noughts.
 *
 * @param value - The number.
 * @param place - The reel's place: 0 for the last digit.
 * @returns How many digits it has turned through.
 */
const turnedAt = (value: number, place: number): number => {
  const span = 10 ** place;
  const turns = Math.floor(value / span);
  return turns + fadedIn(value - turns * span - (span - 1), 1);
};

/**
 * A reel this frame.
 *
 * @param count - The number.
 * @param place - Its place: 0 for the last digit.
 * @param width - How much of a reel wide it is.
 * @returns The reel.
 */
const reelOf = ({ now, before }: Count, place: number, width: number): Reel => {
  const turned = turnedAt(now, place);
  const digit = Math.floor(turned) % 10;
  return { key: `reel${place}`, mark: null, digit, next: (digit + 1) % 10, offset: turned % 1, width, blur: blurOf(turned - turnedAt(before, place)) };
};

/**
 * A number as reels, left to right. A digit it has not reached has no reel; one it is reaching slides
 * in, as wide as it has got, with the comma before it.
 *
 * @param count - The number.
 * @param options - How it is written.
 * @param options.decimals - How many of its last digits follow a point.
 * @param options.grouped - Whether commas part its thousands.
 * @returns Its reels and marks.
 */
export const reelsOf = (count: Count, { decimals = 0, grouped = true } = {}): (Reel | ReelMark)[] => {
  const least = decimals + 1;
  const places = Math.max(least, String(Math.floor(count.now)).length + 1);
  const parts: (Reel | ReelMark)[] = [];
  for (let place = 0; place < places; place++) {
    const width = place < least ? 1 : fadedIn(count.now - (10 ** place - 1), 1);
    if (width <= 0) continue;
    const whole = place - decimals;
    if (decimals > 0 && whole === 0) parts.push({ key: 'point', mark: '.', width: 1 });
    if (grouped && whole > 0 && whole % 3 === 0) parts.push({ key: `comma${place}`, mark: ',', width });
    parts.push(reelOf(count, place, width));
  }
  return parts.toReversed();
};

/**
 * What each part of a date counts to: its day, its month and its year, each on its own reels, so each
 * turns only as it changes, as an odometer's digits do, and all of them together when the date jumps.
 *
 * @param timestamp - The date, UTC; between two midnights, the day it has reached.
 * @returns Its parts, whole numbers.
 */
export const datePartsOf = (timestamp: number): DateParts => {
  const date = new Date(timestamp);
  const year = date.getUTCFullYear();
  return { day: Math.floor(timestamp / DAY_MS), month: year * 12 + date.getUTCMonth(), year };
};

/**
 * A reel of words, as a count turns it: the word it has reached, the next one on, and how far between.
 *
 * @param count - Where it counts, in words.
 * @param count.now - This frame.
 * @param count.before - As the shutter opened.
 * @param wordOf - The word at a whole count.
 * @returns The reel.
 */
const wordReelOf = ({ now, before }: Count, wordOf: (place: number) => string): WordReel => {
  const place = Math.floor(now);
  return { shown: wordOf(place), next: wordOf(place + 1), offset: now - place, blur: blurOf(now - before) };
};

/**
 * A date's day on its reel, as people write it: 1 to 31, the next day's under it.
 *
 * @param count - Its days since the epoch, as they count (`datePartsOf`).
 * @returns The reel.
 */
export const dayReelOf = (count: Count): WordReel => wordReelOf(count, day => String(new Date(day * DAY_MS).getUTCDate()));

/**
 * A date's month on its reel, by its name, the next month's under it.
 *
 * @param count - Its months since the year nought began, as they count (`datePartsOf`).
 * @returns The reel.
 */
export const monthReelOf = (count: Count): WordReel => wordReelOf(count, month => MONTH_NAMES[month % 12] ?? '');

/**
 * How wide a reel of words is: as wide as its word at rest, and between its word's width and the
 * next's as it turns, so what follows it moves over smoothly rather than jumping as it lands.
 *
 * @param reel - The reel.
 * @param widthOf - How wide a word is, measured or known.
 * @returns Its width, in `widthOf`'s units; `null` at rest, where it is its word's own.
 */
export const wordWidthOf = ({ shown, next, offset }: WordReel, widthOf: (word: string) => number | undefined): number | null => {
  const from = widthOf(shown);
  const to = widthOf(next);
  if (offset === 0 || from === undefined || to === undefined) return null;
  return from + (to - from) * offset;
};
