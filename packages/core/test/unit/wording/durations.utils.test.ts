import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { closedForSaid, durationSaid, formatMinutes, saidInYears } from '../../../src/wording/durations.utils';

describe('DurationsUtils', () => {
  describe('durationSaid', () => {
    test('says how long from the exact days: in days under two weeks, weeks under 13, months under two years, then years to the half', () => {
      const spans: [string, string][] = [
        ['2006-06-12', '2006-06-12'],
        ['2006-06-12', '2006-06-21'],
        ['2006-06-12', '2006-06-26'],
        ['2006-06-12', '2006-08-20'],
        ['1995-03-01', '1995-09-01'],
        ['2004-01-01', '2005-12-31'],
        ['2004-01-01', '2006-01-01'],
        ['2020-11-07', '2023-05-14'],
      ];
      expect(spans.map(([from, until]) => durationSaid(toTimestamp(from), toTimestamp(until)))).toEqual([
        '1 day',
        '9 days',
        '2 weeks',
        '9 weeks',
        '6 months',
        '23 months',
        '2 years',
        '2½ years',
      ]);
    });

    test('never rounds up into the next unit: 13 weeks from the first of a month are its whole months, a month short of a year more is still the half', () => {
      expect([durationSaid(toTimestamp('2006-06-01'), toTimestamp('2006-08-31')), durationSaid(toTimestamp('2006-06-01'), toTimestamp('2006-08-30'))]).toEqual([
        '2 months',
        '12 weeks',
      ]);
      expect(durationSaid(toTimestamp('2000-01-15'), toTimestamp('2002-07-14'))).toBe('2 years');
    });
  });

  describe('saidInYears', () => {
    test('says a span in years from two years of whole calendar months, as durationSaid counts them', () => {
      const spans: [string, string][] = [
        ['2004-01-15', '2006-01-14'],
        ['2004-01-15', '2006-01-15'],
      ];
      expect(spans.map(([from, until]) => saidInYears(toTimestamp(from), toTimestamp(until)))).toEqual([false, true]);
    });
  });

  describe('closedForSaid', () => {
    test('says how long what is back was closed, and nothing of a return nobody has dated', () => {
      expect([closedForSaid(toTimestamp('2005-03-01'), toTimestamp('2006-08-01')), closedForSaid(toTimestamp('2005-03-01'), null)]).toEqual([
        'after 17 months',
        null,
      ]);
    });
  });

  describe('formatMinutes', () => {
    test('says minutes under an hour, rounded', () => {
      expect(formatMinutes(44.6)).toBe('45 min');
    });

    test('says hours and the minutes over', () => {
      expect(formatMinutes(60)).toBe('1 h');
      expect(formatMinutes(112)).toBe('1 h 52 min');
    });
  });
});
