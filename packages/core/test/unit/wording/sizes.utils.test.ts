import { COVERAGE_BANDS } from '@raillineage/engine/coverage.constants';
import { describe, expect, test } from 'vitest';
import { coverageBandSaid, formatArea, formatKm, formatPlanFacts, formatStat, formatStats, formatWalk } from '../../../src/wording/sizes.utils';

describe('SizesUtils', () => {
  describe('formatWalk', () => {
    test('gives a walk under a kilometre in metres, a longer one in km', () => {
      expect([400, 800, 999, 1000, 1200, 2000].map(formatWalk)).toEqual(['400 m', '800 m', '999 m', '1 km', '1.2 km', '2 km']);
    });
  });

  describe('coverageBandSaid', () => {
    test("says each of coverage's bands by the walk it spans, its unit once where both ends share it", () => {
      expect([...COVERAGE_BANDS.keys()].map(position => coverageBandSaid(COVERAGE_BANDS, position))).toEqual([
        'Under 400 m',
        '400–800 m',
        '800 m – 1.2 km',
        '1.2–1.6 km',
        '1.6–2 km',
      ]);
    });

    test('refuses a band the coverage does not have, naming it', () => {
      expect(() => coverageBandSaid(COVERAGE_BANDS, COVERAGE_BANDS.length)).toThrow(`coverage band ${COVERAGE_BANDS.length}`);
    });
  });

  describe('formatKm', () => {
    test('gives a length of track in whole kilometres, its thousands marked', () => {
      expect([744.6, 12, 0.4, 1102.2].map(formatKm)).toEqual(['745 km', '12 km', '0 km', '1,102 km']);
    });
  });

  describe('formatArea', () => {
    test('gives a big area in whole km², grouped, and a small one to a decimal, rounded to it first', () => {
      expect([1572.4, 3.44, 9.94, 9.96, 10, 0].map(formatArea)).toEqual(['1,572 km²', '3.4 km²', '9.9 km²', '10 km²', '10 km²', '0.0 km²']);
    });
  });

  describe('formatStat', () => {
    test('writes each measure of a network with its unit, one in the singular', () => {
      expect([formatStat(1284, 'stations'), formatStat(1, 'stations'), formatStat(1, 'lines'), formatStat(18, 'lines'), formatStat(744.6, 'km')]).toEqual([
        '1,284 stations',
        '1 station',
        '1 line',
        '18 lines',
        '745 km',
      ]);
    });
  });

  describe('formatStats', () => {
    test('says what is on the map, shorter for a phone', () => {
      expect(formatStats({ stations: 384, km: 744.6, lines: 20 })).toBe('384 stations · 745 km · 20 lines');
      expect(formatStats({ stations: 1, km: 2, lines: 1 })).toBe('1 station · 2 km · 1 line');
      expect(formatStats({ stations: 384, km: 744.6, lines: 20 }, true)).toBe('384 st. · 745 km');
      expect(formatStats({ stations: 1284, km: 1102.2, lines: 20 }, true)).toBe('1,284 st. · 1,102 km');
    });
  });

  describe('formatPlanFacts', () => {
    test('says what a plan adds, leaving out what it adds none of', () => {
      expect(formatPlanFacts({ stations: 4, km: 6.2 })).toBe('adds 4 stations · 6 km');
      expect(formatPlanFacts({ stations: 1, km: 0.2 })).toBe('adds 1 station');
      expect(formatPlanFacts({ stations: 0, km: 3 })).toBe('adds 3 km');
      expect(formatPlanFacts({ stations: 0, km: 0.2 })).toBe('');
    });
  });
});
