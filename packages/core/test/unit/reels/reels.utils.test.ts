import { DAY_MS, toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { BLUR_PER_DIGIT, COUNT_MS, LEAST_BLUR, MOST_BLUR, SHUTTER_MS } from '../../../src/reels/reels.constants';
import type { Count, Counting, Reel, ReelMark } from '../../../src/reels/reels.types';
import {
  allRestingOn,
  countedAt,
  countedOnTo,
  countingsOnTo,
  countOf,
  countsOf,
  datePartsOf,
  dayReelOf,
  monthReelOf,
  reelsOf,
  restingOn,
  spokenCount,
  stillCounting,
  wordWidthOf,
} from '../../../src/reels/reels.utils';
import { formatShare, shareNumberOf } from '../../../src/wording/counts.utils';

/** How long a count takes, ms, where it makes no odds. */
const LENGTH = 1000;

/**
 * A number standing still.
 *
 * @param value - The number.
 * @returns Its count.
 */
const still = (value: number): Count => ({ now: value, before: value });

/**
 * The reels of a number, without its marks.
 *
 * @param parts - What `reelsOf` gave.
 * @returns The reels.
 */
const reelsIn = (parts: (Reel | ReelMark)[]): Reel[] => parts.filter((part): part is Reel => part.mark === null);

/**
 * A number as it reads at rest.
 *
 * @param parts - What `reelsOf` gave.
 * @returns It as text.
 */
const textOf = (parts: (Reel | ReelMark)[]): string => parts.map(part => part.mark ?? part.digit).join('');

/**
 * Where a number that counts stands.
 *
 * @param counting - How it counts.
 * @param time - The page's clock, ms.
 * @returns Where it is.
 */
const standing = ({ from, to, startedAt }: Counting, time: number): number => countOf(from, to, time - startedAt).now;

describe('ReelsUtils', () => {
  describe('restingOn', () => {
    test('stands on the first value it is told, with nothing to count, at any time', () => {
      expect(standing(restingOn(1960), 0)).toBe(1960);
      expect(standing(restingOn(1960), 123_456)).toBe(1960);
    });

    test('comes to a whole number', () => {
      expect(standing(restingOn(7.6), 0)).toBe(8);
    });
  });

  describe('countedOnTo', () => {
    test('counts on to a change from where the number rests, and rests on it', () => {
      const counting = countedOnTo(restingOn(10), 20, COUNT_MS);
      expect(standing(counting, COUNT_MS)).toBe(10);
      expect(standing(counting, COUNT_MS * 1.5)).toBeGreaterThan(10);
      expect(standing(counting, COUNT_MS * 1.5)).toBeLessThan(20);
      expect(standing(counting, COUNT_MS * 2)).toBe(20);
    });

    test('counts on from where it has got to, when told another value partway', () => {
      const first = countedOnTo(restingOn(0), 100, 1000);
      const reached = standing(first, 1000 + COUNT_MS / 2);
      const second = countedOnTo(first, 200, 1000 + COUNT_MS / 2);
      expect(reached).toBeGreaterThan(0);
      expect(reached).toBeLessThan(100);
      expect(second).toEqual({ from: reached, to: 200, startedAt: 1000 + COUNT_MS / 2 });
    });

    test('starts afresh from where it landed, once a count is over', () => {
      expect(countedOnTo(countedOnTo(restingOn(0), 100, 0), 150, COUNT_MS * 3)).toEqual({ from: 100, to: 150, startedAt: COUNT_MS * 3 });
    });

    test('counts on as a change is drawn, only as it changes a whole number', () => {
      const counting = restingOn(7.2);
      expect(countedOnTo(counting, 7.4, 100)).toBe(counting);
      expect(countedOnTo(counting, 7.6, 100)).toEqual({ from: 7, to: 8, startedAt: 100 });
    });

    test('starts the year where it is first told, and counts it on from there', () => {
      const counting = countedOnTo(restingOn(1960), 1970, 0);
      expect(standing(counting, 0)).toBe(1960);
      expect(standing(counting, COUNT_MS / 2)).toBeGreaterThan(1960);
      expect(standing(counting, COUNT_MS / 2)).toBeLessThan(1970);
    });
  });

  describe('countedAt', () => {
    test('starts where it counts from, and lands on a whole number', () => {
      expect(countedAt(10, 20, 0, LENGTH)).toBe(10);
      expect(countedAt(10, 20.4, LENGTH, LENGTH)).toBe(20);
    });

    test('slows as it arrives', () => {
      const firstHalf = countedAt(0, 100, LENGTH / 2, LENGTH);
      expect(firstHalf).toBeGreaterThan(50);
    });

    test.each([
      [6, 10],
      [1995, 1996],
      [12, 10],
    ])('slows all the way from %s to %s, never speeding up or going past where it lands', (from, to) => {
      const moments = Array.from({ length: LENGTH / 10 + 1 }, (_, moment) => countedAt(from, to, moment * 10, LENGTH));
      const steps = moments.slice(1).map((moment, place) => Math.abs(moment - (moments[place] ?? 0)));
      expect(moments.filter(moment => (moment - to) * Math.sign(to - from) > 0)).toEqual([]);
      expect(steps.slice(1).filter((step, place) => step > (steps[place] ?? 0) + 1e-9)).toEqual([]);
    });

    test('stands still where there is nothing to count', () => {
      expect(countedAt(5, 5, LENGTH * 0.9, LENGTH)).toBe(5);
    });

    test('rests on it for ever, so a scene over has no motion', () => {
      expect(countedAt(0, 100, Infinity, LENGTH)).toBe(100);
    });
  });

  describe('spokenCount', () => {
    test('reads out what it comes to, its thousands parted, or left whole as a year is', () => {
      expect(spokenCount({ now: 1960, before: 1960 }, { decimals: 0, grouped: true })).toBe('1,960');
      expect(spokenCount({ now: 1960, before: 1960 }, { decimals: 0, grouped: false })).toBe('1960');
      expect(spokenCount({ now: 1234.4, before: 1200 }, { decimals: 1, grouped: true })).toBe('123.4');
    });
  });

  describe('countingsOnTo', () => {
    test('leaves them as they are while none comes to another whole number', () => {
      const countings = allRestingOn({ day: 10, year: 1975 });
      expect(countingsOnTo(countings, { day: 10.2, year: 1975 }, 100)).toBe(countings);
    });

    test('starts those that change together on the one clock, landing together, and rests the rest', () => {
      const countings = countingsOnTo(allRestingOn({ day: 10, month: 5, year: 1975 }), { day: 5000, month: 170, year: 1975 }, 100);
      expect(countings.day.startedAt).toBe(100);
      expect(countings.month.startedAt).toBe(100);
      expect(countings.year).toEqual(restingOn(1975));
      const started = countsOf(countings, 100);
      expect([started.day.now, started.month.now, started.year.now]).toEqual([10, 5, 1975]);
      expect(stillCounting(countings, 100 + COUNT_MS - 1)).toBe(true);
      expect(stillCounting(countings, 100 + COUNT_MS)).toBe(false);
      const { day, month, year } = countsOf(countings, 100 + COUNT_MS);
      expect([day.now, month.now, year.now]).toEqual([5000, 170, 1975]);
    });
  });

  describe('countOf', () => {
    test('says where it was as the shutter opened', () => {
      expect(countOf(0, 100, 200, LENGTH)).toEqual({ now: countedAt(0, 100, 200, LENGTH), before: countedAt(0, 100, 200 - SHUTTER_MS, LENGTH) });
    });

    test('has no motion at rest', () => {
      const { now, before } = countOf(0, 100, Infinity, LENGTH);
      expect(now).toBe(before);
    });
  });

  describe('reelsOf a share', () => {
    test.each([0, 0.004, 0.042, 0.0996, 0.1, 0.34, 1])('writes %s on reels as `formatShare` does as text', share => {
      const { value, decimals } = shareNumberOf(share);
      expect(`${textOf(reelsOf(still(value), { decimals }))}%`).toBe(formatShare(share));
    });
  });

  describe('reelsOf', () => {
    test('reads as the number at rest, each reel square in its window', () => {
      const parts = reelsOf(still(407));
      expect(textOf(parts)).toBe('407');
      expect(reelsIn(parts).map(({ offset }) => offset)).toEqual([0, 0, 0]);
    });

    test('shows nought for nothing', () => {
      expect(textOf(reelsOf(still(0)))).toBe('0');
    });

    test('parts thousands with commas, unless told not to, as a year', () => {
      expect(textOf(reelsOf(still(1_234_567)))).toBe('1,234,567');
      expect(textOf(reelsOf(still(1995), { grouped: false }))).toBe('1995');
    });

    test('keeps a point and a digit before it', () => {
      expect(textOf(reelsOf(still(4), { decimals: 1 }))).toBe('0.4');
      expect(textOf(reelsOf(still(42), { decimals: 1 }))).toBe('4.2');
    });

    test('turns the last digit with the number, and leaves the next until it comes round', () => {
      const [tens, units] = reelsIn(reelsOf(still(23.5)));
      expect(units).toMatchObject({ digit: 3, next: 4, offset: 0.5 });
      expect(tens).toMatchObject({ digit: 2, offset: 0 });
    });

    test('carries as an odometer does: every reel turning together from nines to noughts', () => {
      const [hundreds, tens, units] = reelsIn(reelsOf(still(199.5)));
      expect([hundreds?.offset, tens?.offset, units?.offset]).toEqual([0.5, 0.5, 0.5]);
      expect(hundreds).toMatchObject({ digit: 1, next: 2 });
      expect(tens).toMatchObject({ digit: 9, next: 0 });
    });

    test('slides a new digit in as the number reaches it, and its comma with it', () => {
      const parts = reelsOf(still(999.5));
      expect(parts[0]).toMatchObject({ digit: 0, width: 0.5 });
      expect(parts[1]).toMatchObject({ mark: ',', width: 0.5 });
      expect(reelsIn(reelsOf(still(98.5)))).toHaveLength(2);
    });

    test('keeps a reel still sharp, and blurs one by how far it turned as the shutter was open', () => {
      const [tens, units] = reelsIn(reelsOf({ now: 21.5, before: 21 }));
      const [, further] = reelsIn(reelsOf({ now: 21.8, before: 21 }));
      expect(tens?.blur).toBe(0);
      expect(units?.blur).toBeGreaterThan(LEAST_BLUR);
      expect(units?.blur).toBeLessThan(MOST_BLUR);
      expect(further?.blur).toBeGreaterThan(units?.blur ?? MOST_BLUR);
      expect(reelsIn(reelsOf(still(21))).map(({ blur }) => blur)).toEqual([0, 0]);
    });

    test('draws a reel that barely turned sharp, its blur too faint to see', () => {
      const [, units] = reelsIn(reelsOf({ now: 21.004, before: 21 }));
      expect(units?.offset).toBeGreaterThan(0);
      expect(units?.blur).toBe(0);
    });

    test('blurs a reel that turned just far enough, by the least blur worth drawing', () => {
      const [units] = reelsIn(reelsOf({ now: LEAST_BLUR / BLUR_PER_DIGIT, before: 0 }));
      expect(units?.blur).toBe(LEAST_BLUR);
    });

    test('keys each reel by its place and each mark by its own, so each keeps its window as the number grows', () => {
      expect(reelsOf(still(1234)).map(({ key }) => key)).toEqual(['reel3', 'comma3', 'reel2', 'reel1', 'reel0']);
      expect(reelsOf(still(42), { decimals: 1 }).map(({ key }) => key)).toEqual(['reel1', 'point', 'reel0']);
    });

    test('smears a reel spinning fast no further than the most', () => {
      const [units] = reelsIn(reelsOf({ now: 9, before: 2 })).slice(-1);
      expect(units?.blur).toBe(MOST_BLUR);
    });
  });

  describe('datePartsOf', () => {
    test('counts a day by days, its month by months and its year by years, each a whole number', () => {
      const day = datePartsOf(toTimestamp('1975-06-15'));
      const next = datePartsOf(toTimestamp('1975-06-16'));
      expect(next).toEqual({ day: day.day + 1, month: day.month, year: 1975 });
      expect(datePartsOf(toTimestamp('1975-07-01')).month).toBe(day.month + 1);
      expect(datePartsOf(toTimestamp('1976-01-01')).month - day.month).toBe(7);
    });

    test('stays on the day it has reached until the next midnight', () => {
      expect(datePartsOf(toTimestamp('1975-06-15') + DAY_MS * 0.9)).toEqual(datePartsOf(toTimestamp('1975-06-15')));
    });
  });

  describe('dayReelOf', () => {
    const day = (date: string) => datePartsOf(toTimestamp(date)).day;

    test('reads as the day of its month at rest, square in its window', () => {
      expect(dayReelOf(still(day('1975-06-15')))).toEqual({ shown: '15', next: '16', offset: 0, blur: 0 });
    });

    test("turns from a month's last day to the next month's first", () => {
      expect(dayReelOf(still(day('1975-05-31') + 0.5))).toMatchObject({ shown: '31', next: '1', offset: 0.5 });
      expect(dayReelOf(still(day('1976-02-29') + 0.25))).toMatchObject({ shown: '29', next: '1', offset: 0.25 });
    });

    test('blurs by how far it turned as the shutter was open, no further than the most', () => {
      const today = day('1975-06-15');
      expect(dayReelOf({ now: today + 0.5, before: today + 0.4 }).blur).toBeGreaterThan(LEAST_BLUR);
      expect(dayReelOf({ now: today + 40, before: today }).blur).toBe(MOST_BLUR);
    });
  });

  describe('monthReelOf', () => {
    const month = (date: string) => datePartsOf(toTimestamp(date)).month;

    test("reads as its month's name at rest, and turns to the next one's, December to January", () => {
      expect(monthReelOf(still(month('1975-06-15')))).toEqual({ shown: 'June', next: 'July', offset: 0, blur: 0 });
      expect(monthReelOf(still(month('1975-12-01') + 0.5))).toMatchObject({ shown: 'December', next: 'January', offset: 0.5 });
    });
  });

  describe('wordWidthOf', () => {
    test("is its word's own at rest, and between its word's and the next's as it turns", () => {
      const widths = new Map([
        ['May', 2],
        ['June', 2.5],
      ]);
      expect(wordWidthOf({ shown: 'May', next: 'June', offset: 0, blur: 0 }, word => widths.get(word))).toBeNull();
      expect(wordWidthOf({ shown: 'May', next: 'June', offset: 0.5, blur: 0 }, word => widths.get(word))).toBe(2.25);
    });

    test("is its word's own while a width is not known, its own or the next's", () => {
      const known = new Map([['May', 2]]);
      expect(wordWidthOf({ shown: 'May', next: 'June', offset: 0.5, blur: 0 }, word => new Map<string, number>().get(word))).toBeNull();
      expect(wordWidthOf({ shown: 'May', next: 'June', offset: 0.5, blur: 0 }, word => known.get(word))).toBeNull();
      expect(wordWidthOf({ shown: 'June', next: 'May', offset: 0.5, blur: 0 }, word => known.get(word))).toBeNull();
    });
  });
});
