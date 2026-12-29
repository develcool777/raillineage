import { asCity } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { engineOf } from '../../../src/engine/engine.utils';
import { busiestDecade, networkHistory, openingsByDecade, statsAt, statsDrawn } from '../../../src/engine/history.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf } from '../../support/facts.utils';

describe('HistoryUtils', () => {
  describe('statsDrawn', () => {
    const done = { stations: 10, km: 20, lines: 2 };
    const after = { stations: 16, km: 30, lines: 3 };

    test('is the size before the change until it begins, and the size after once drawn', () => {
      expect(statsDrawn(done, after, 0)).toEqual(done);
      expect(statsDrawn(done, after, 1)).toEqual(after);
    });

    test('counts a station or a line as soon as the change has begun on it, whole, and track as far as it has got', () => {
      expect(statsDrawn(done, after, 0.01)).toEqual({ stations: 11, km: 20.1, lines: 3 });
      expect(statsDrawn(done, after, 0.5)).toEqual({ stations: 13, km: 25, lines: 3 });
    });

    test('counts down for a closure', () => {
      const closed = { stations: 10, km: 20, lines: 2 };
      expect(statsDrawn({ stations: 16, km: 30, lines: 3 }, closed, 0.5)).toEqual({ stations: 13, km: 25, lines: 2 });
    });
  });

  describe('networkHistory', () => {
    test('takes every year from the start, each as at its end', () => {
      const { index, timeline } = engineOf(factsOf(asCity(tinyNetwork())));
      const years = networkHistory(index, timeline, 2026);
      expect(years[0]?.year).toBe(1899);
      expect(years.at(-1)?.year).toBe(2026);
      expect(years).toHaveLength(2026 - 1899 + 1);
      expect(years.find(entry => entry.year === 1935)).toMatchObject(statsAt(index, timeline, timeline.cursorAt(Date.UTC(1935, 11, 31))));
    });
  });

  describe('busiestDecade', () => {
    test('finds the decade most stations opened in, the earliest of a tie', () => {
      const decades = [
        { decade: 1960, stations: 3 },
        { decade: 1970, stations: 9 },
        { decade: 1980, stations: 9 },
      ];
      expect(busiestDecade(decades)).toEqual({ decade: 1970, stations: 9 });
    });

    test('finds none in no decades', () => {
      expect(busiestDecade([])).toBeNull();
    });
  });

  describe('openingsByDecade', () => {
    test('counts each decade, one with none between too', () => {
      expect(openingsByDecade([1900, 1905, 1931])).toEqual([
        { decade: 1900, stations: 2 },
        { decade: 1910, stations: 0 },
        { decade: 1920, stations: 0 },
        { decade: 1930, stations: 1 },
      ]);
    });

    test('has no decade with no station', () => {
      expect(openingsByDecade([])).toEqual([]);
    });
  });
});
