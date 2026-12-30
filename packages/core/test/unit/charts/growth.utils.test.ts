import { describe, expect, test } from 'vitest';
import { growthSeries } from '../../../src/charts/growth.utils';

describe('GrowthUtils', () => {
  describe('growthSeries', () => {
    test('takes one measure, year by year', () => {
      const years = [
        { year: 1900, stations: 3, km: 2.5, lines: 1 },
        { year: 1901, stations: 5, km: 4, lines: 2 },
      ];
      expect(growthSeries(years, 'km')).toEqual([
        { year: 1900, value: 2.5 },
        { year: 1901, value: 4 },
      ]);
    });
  });
});
