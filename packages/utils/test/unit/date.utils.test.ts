import { describe, expect, test } from 'vitest';
import { DAY_MS, YEAR_MS, dayMonthOf, decadeOf, endOfYear, monthYearOf, toIsoDate, toTimestamp, todayTimestamp, yearOf } from '../../src/date.utils';

describe('DateUtils', () => {
  describe('toTimestamp', () => {
    test('reads an ISO date as its UTC midnight', () => {
      expect(toTimestamp('1863-01-10')).toBe(Date.UTC(1863, 0, 10));
    });
  });

  describe('toIsoDate', () => {
    test('writes a timestamp as its UTC date, the way it was read', () => {
      expect(toIsoDate(Date.UTC(1968, 2, 7, 23, 59))).toBe('1968-03-07');
      expect(toIsoDate(toTimestamp('1900-07-30'))).toBe('1900-07-30');
    });
  });

  describe('todayTimestamp', () => {
    test("is today's UTC midnight", () => {
      const today = todayTimestamp();
      expect(today % DAY_MS).toBe(0);
      expect(Date.now() - today).toBeLessThan(DAY_MS);
      expect(Date.now()).toBeGreaterThanOrEqual(today);
    });
  });

  describe('DAY_MS and YEAR_MS', () => {
    test('are a day and an average year, leap days included', () => {
      expect(toTimestamp('2000-01-02') - toTimestamp('2000-01-01')).toBe(DAY_MS);
      expect(toTimestamp('2004-01-01') - toTimestamp('2000-01-01')).toBe(4 * YEAR_MS);
    });
  });

  describe('yearOf', () => {
    test("gives a timestamp's year in UTC, whatever the hour", () => {
      expect(yearOf(Date.UTC(1999, 11, 31, 23, 59))).toBe(1999);
      expect(yearOf(Date.UTC(2000, 0, 1))).toBe(2000);
    });
  });

  describe('dayMonthOf', () => {
    test('writes the day and the month of a day, in UTC', () => {
      expect([toTimestamp('2006-08-20'), toTimestamp('1896-01-01'), Date.UTC(1999, 11, 31, 23, 59)].map(dayMonthOf)).toEqual([
        '20 August',
        '1 January',
        '31 December',
      ]);
    });
  });

  describe('monthYearOf', () => {
    test('writes the month and the year of a day, in UTC', () => {
      expect([toTimestamp('2006-08-20'), toTimestamp('1896-01-01'), Date.UTC(1999, 11, 31, 23, 59)].map(monthYearOf)).toEqual([
        'August 2006',
        'January 1896',
        'December 1999',
      ]);
    });
  });

  describe('endOfYear', () => {
    test("is the year's 31 December", () => {
      expect(toIsoDate(endOfYear(1935))).toBe('1935-12-31');
    });
  });

  describe('decadeOf', () => {
    test('gives the first year of its decade', () => {
      expect([1960, 1969, 1970, 2026].map(decadeOf)).toEqual([1960, 1960, 1970, 2020]);
    });
  });
});
