import { NetworkFacts } from '@raillineage/network/facts.service';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import type { CityIndex } from '@raillineage/parser/cityIndex.types';
import { fileOf } from '@raillineage/parser/files.utils';
import { readCityIndex, readNetwork, storedCities, storedCity, writeCityIndex } from '@raillineage/parser/stored.utils';
import { folderApart } from '@raillineage/parser/testing/folders';
import { keysOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { SUMMARY_DAY } from '../../../../src/data/summary/summary.constants.ts';
import { inListOrder, summaryOf, writeSummaries } from '../../../../src/data/summary/summary.utils.ts';

/** Every city's network. */
const CITIES = storedCities().map(city => ({ city: city.id, network: readNetwork(city) }));

/**
 * A city's network, by its id.
 *
 * @param id - The city's folder.
 * @returns Its network.
 */
const cityOf = (id: string) => {
  const found = CITIES.find(candidate => candidate.city === id);
  if (!found) throw new Error(`No city ${id}`);
  return found;
};

describe('SummaryUtils', () => {
  describe('summaryOf', () => {
    test('sums up a network with a history: when it opened, its lines and stations', () => {
      const { network } = cityOf('london');
      const entry = summaryOf(network);
      expect(entry).toMatchObject({ name: 'London', country: 'United Kingdom', openedYear: 1863, planOnly: false });
      expect(entry.lines).toBeGreaterThan(10);
      expect(entry.plans).toBe(keysOf(network.plans ?? {}).length);
    });

    test('counts as of its stated day, whatever the clock says: a change dated in between moves nothing', () => {
      const network = tinyNetwork();
      vi.useFakeTimers({ toFake: ['Date'], now: Date.UTC(1950, 0, 1) });
      onTestFinished(() => {
        vi.useRealTimers();
      });
      const before = summaryOf(network);
      vi.setSystemTime(Date.UTC(1990, 0, 1));
      expect(summaryOf(network)).toEqual(before);
      expect(before).toMatchObject({ lines: NetworkFacts.create(network, { today: toTimestamp(SUMMARY_DAY) }).summary().lines });
    });

    test('sums up a network never built by its first plan', () => {
      const entry = summaryOf(cityOf('bratislava').network);
      expect(entry).toMatchObject({ planOnly: true, openedYear: null });
      expect(entry.stations).toBeGreaterThan(0);
      expect(entry.lines).toBeGreaterThan(0);
    });
  });

  describe('inListOrder', () => {
    /** A summary in a country, the rest of it alike. */
    const inCountry = (country: string) => ({ ...summaryOf(cityOf('london').network), country });

    test('keeps the order the list had, a new city after the last of its country, else last, a city gone left out', () => {
      const previous: CityIndex = { first: inCountry('One'), gone: inCountry('One'), second: inCountry('Two'), third: inCountry('One') };
      const summaries: CityIndex = {
        new: inCountry('Three'),
        second: inCountry('Two'),
        added: inCountry('Two'),
        third: inCountry('One'),
        first: inCountry('One'),
      };
      expect(keysOf(inListOrder(summaries, previous))).toEqual(['first', 'second', 'added', 'third', 'new']);
    });
  });

  describe('writeSummaries', () => {
    /** Two cities, in the order they are found. */
    const FOUND = ['kyiv', 'london'].map(id => storedCity(id));

    test('the list of cities sums up every city as it is, in its own order (pnpm data:summaries)', () => {
      const kept = required(readCityIndex() ?? undefined, 'the list of cities');
      const index: CityIndex = Object.fromEntries(CITIES.map(({ city, network }) => [city, summaryOf(network)]));
      expect(JSON.stringify(inListOrder(index, kept))).toBe(JSON.stringify(kept));
    });

    test('writes every city summed up, in the order found, and says how many', () => {
      const root = folderApart();
      const said = vi.fn();
      writeSummaries(said, FOUND, root);
      expect(readCityIndex(root)).toEqual({ kyiv: summaryOf(cityOf('kyiv').network), london: summaryOf(cityOf('london').network) });
      expect(said).toHaveBeenCalledWith(expect.stringMatching(/: 2 cities$/));
    });

    test('keeps the order the list had', () => {
      const root = folderApart();
      writeCityIndex({ london: summaryOf(cityOf('london').network), kyiv: summaryOf(cityOf('kyiv').network) }, root);
      writeSummaries(vi.fn(), FOUND, root);
      expect(keysOf(required(readCityIndex(root) ?? undefined, 'the list written'))).toEqual(['london', 'kyiv']);
    });

    test("refuses a city outside its country's folder, and writes nothing", () => {
      const root = folderApart();
      const kyiv = storedCity('kyiv');
      const astray = { root, country: 'poland', id: kyiv.id };
      const network = join(root, fileOf(astray, 'network'));
      mkdirSync(dirname(network), { recursive: true });
      copyFileSync(join(kyiv.root, fileOf(kyiv, 'network')), network);
      expect(() => writeSummaries(vi.fn(), [astray], root)).toThrow("poland/kyiv/kyiv.json: its country, Ukraine, is not its folder's");
      expect(readCityIndex(root)).toBeNull();
    });
  });
});
