import { describe, expect, test } from 'vitest';
import { counted, formatNumber, pluralOf } from '../../../src/wording/counts.utils';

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
  });

  describe('counted', () => {
    test('puts the noun in the plural but for one, the count written as numbers are', () => {
      expect([counted(0, 'line'), counted(1, 'line'), counted(2, 'line'), counted(1284, 'station')]).toEqual([
        '0 lines',
        '1 line',
        '2 lines',
        '1,284 stations',
      ]);
    });
  });
});
