import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { dayMonthOf, formatDay, formatDays, monthYearOf } from '../../../src/wording/dates.utils';

describe('DatesUtils', () => {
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

  describe('formatDay', () => {
    test('writes a day as people write it, in UTC', () => {
      expect(formatDay(Date.UTC(1968, 11, 1))).toBe('1 December 1968');
      expect(formatDay(Date.UTC(1960, 10, 6, 23, 59))).toBe('6 November 1960');
    });
  });

  describe('formatDays', () => {
    test('writes a span of days, the year once where they share it', () => {
      expect(formatDays(Date.UTC(2006, 5, 12), Date.UTC(2006, 7, 20))).toBe('12 June – 20 August 2006');
      expect(formatDays(Date.UTC(2020, 10, 7), Date.UTC(2022, 4, 14))).toBe('7 November 2020 – 14 May 2022');
    });
  });
});
