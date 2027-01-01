import { describe, expect, test } from 'vitest';
import { counted, formatNumber, formatShare, pluralOf, shareNumberOf } from '../../../src/wording/counts.utils';

describe('CountsUtils', () => {
  describe('formatNumber', () => {
    test('rounds a value and marks its thousands', () => {
      expect(formatNumber(1284.4)).toBe('1,284');
      expect(formatNumber(7.6)).toBe('8');
    });
  });

  describe('pluralOf', () => {
    test('reads as a count rounds, for one still counting', () => {
      expect([pluralOf(1, 'line'), pluralOf(1.2, 'line'), pluralOf(2, 'line'), pluralOf(0, 'line')]).toEqual(['line', 'line', 'lines', 'lines']);
    });

    test('takes a plural that is not the noun and an "s"', () => {
      expect([pluralOf(1, 'city', 'cities'), pluralOf(2, 'city', 'cities')]).toEqual(['city', 'cities']);
    });
  });

  describe('counted', () => {
    test('puts the noun in the plural but for one, the count written as numbers are', () => {
      expect([counted(0, 'line'), counted(1, 'line'), counted(2, 'line'), counted(1284, 'station')]).toEqual([
        '0 lines',
        '1 line',
        '2 lines',
        '1,284 stations',
      ]);
      expect([counted(1, 'city', 'cities'), counted(12, 'city', 'cities')]).toEqual(['1 city', '12 cities']);
    });
  });

  describe('shareNumberOf', () => {
    test('writes a share as a whole percentage from 10, and to a tenth under it, rounded to its tenth first', () => {
      expect([0.342, 0.1, 0.0996, 0.0994, 0.042, 0.0001, 0, 1].map(shareNumberOf)).toEqual([
        { value: 34, decimals: 0 },
        { value: 10, decimals: 0 },
        { value: 10, decimals: 0 },
        { value: 99, decimals: 1 },
        { value: 42, decimals: 1 },
        { value: 0, decimals: 1 },
        { value: 0, decimals: 0 },
        { value: 100, decimals: 0 },
      ]);
    });
  });

  describe('formatShare', () => {
    test('gives a whole percentage, with a decimal under 10, and none for nothing', () => {
      expect([0.342, 0.0996, 0.0994, 0.042, 0.0001, 0, 1].map(formatShare)).toEqual(['34%', '10%', '9.9%', '4.2%', '0.0%', '0%', '100%']);
    });
  });
});
