import { describe, expect, test } from 'vitest';
import { decadeHeading, formatPlanFacts, formatShare, formatStats, formatWalk, lineColor, lineInk } from '~/utils/format.utils';

describe('FormatUtils', () => {
  describe('lineColor', () => {
    test("gives a line's colour in both themes, for the page's colour scheme to pick", () => {
      expect(lineColor({ light: '#ff0000', dark: '#ff6666' })).toBe('light-dark(#ff0000, #ff6666)');
    });
  });

  describe('lineInk', () => {
    test("writes on a line's colour in the ink that reads on it, in each theme", () => {
      expect(lineInk({ light: '#e2231a', dark: '#f2c500' })).toBe('light-dark(#ffffff, #16181d)');
    });
  });

  describe('formatShare', () => {
    test('gives a whole percentage, with a decimal under 10, and none for nothing', () => {
      expect([0.342, 0.0996, 0.0994, 0.042, 0.0001, 0, 1].map(formatShare)).toEqual(['34%', '10%', '9.9%', '4.2%', '0.0%', '0%', '100%']);
    });
  });

  describe('formatWalk', () => {
    test('gives a walk under a kilometre in metres, a longer one in km', () => {
      expect([400, 800, 1200, 1000, 2000].map(formatWalk)).toEqual(['400 m', '800 m', '1.2 km', '1 km', '2 km']);
    });
  });

  describe('formatPlanFacts', () => {
    test('says what a plan adds, leaving out what it adds none of', () => {
      expect(formatPlanFacts(4, 6.2)).toBe('adds 4 stations · 6 km');
      expect(formatPlanFacts(1, 0.2)).toBe('adds 1 station');
      expect(formatPlanFacts(0, 3)).toBe('adds 3 km');
      expect(formatPlanFacts(0, 0.2)).toBe('');
    });
  });

  describe('formatStats', () => {
    test('says what is on the map, shorter for a phone', () => {
      expect(formatStats({ stations: 384, km: 744.6, lines: 20 })).toBe('384 stations · 745 km · 20 lines');
      expect(formatStats({ stations: 1, km: 2, lines: 1 })).toBe('1 station · 2 km · 1 line');
      expect(formatStats({ stations: 384, km: 744.6, lines: 20 }, true)).toBe('384 st. · 745 km');
    });
  });

  describe('decadeHeading', () => {
    test("names the decade of a date, or Plan for a plan's change", () => {
      expect(decadeHeading(Date.UTC(1933, 6, 31))).toBe('1930s');
      expect(decadeHeading(Date.UTC(1940, 0, 1))).toBe('1940s');
      expect(decadeHeading(null)).toBe('Plan');
    });
  });
});
