import { keysOf } from '@raillineage/utils/collection.utils';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { SERVED_FOLDER } from '../../../src/files/files.constants';
import type { CityFile } from '../../../src/files/files.types';
import { countryFolderOf, fileOf } from '../../../src/files/files.utils';
import { CITY_INDEX, fetchBoundary, fetchNetwork, servedAddressOf } from '../../../src/files/served.utils';
import { DATA_FOLDER, readCityIndex } from '../../../src/files/stored.utils';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { islandOutline } from '../../support/factories/storedFiles.utils';

/** Every city the site lists. */
const LISTED = keysOf(CITY_INDEX);

/** Each file every city listed keeps; a story only some do. */
const KEPT_BY_EVERY_CITY: CityFile[] = ['network', 'boundary', 'dark', 'light', 'social'];

/**
 * A city's folder, as the list names its country.
 *
 * @param city - The city's id.
 * @returns Its folder.
 */
const folderOf = (city: string) => ({ country: countryFolderOf(CITY_INDEX[city]!.country), id: city });

/**
 * A file as a URL of its own, so a fetch reads it with no server.
 *
 * @param file - The file's contents.
 * @returns The URL.
 */
const servedAsData = (file: unknown): string => `data:application/json,${encodeURIComponent(JSON.stringify(file))}`;

describe('ServedUtils', () => {
  describe('CITY_INDEX', () => {
    test('is the list of cities as the parser reads it', () => {
      expect(CITY_INDEX).toEqual(readCityIndex());
      expect(LISTED.length).toBeGreaterThan(0);
    });
  });

  describe('servedAddressOf', () => {
    test("serves each of a city's files at its place in the data, under data/", () => {
      for (const city of LISTED)
        for (const file of [...KEPT_BY_EVERY_CITY, 'story'] as const)
          expect(servedAddressOf(city, file)).toBe(`${SERVED_FOLDER}/${fileOf(folderOf(city), file)}`);
    });

    test.each(LISTED.map(city => ({ city })))('$city: keeps its network, outline and pictures where they are served', ({ city }) => {
      expect(KEPT_BY_EVERY_CITY.filter(file => !existsSync(join(DATA_FOLDER, fileOf(folderOf(city), file))))).toEqual([]);
    });

    test('refuses a city not in the list', () => {
      expect(() => servedAddressOf('atlantis', 'network')).toThrow('atlantis');
    });
  });

  describe('fetchNetwork', () => {
    test('takes the network served', async () => {
      await expect(fetchNetwork(servedAsData(plannedNetwork()))).resolves.toEqual(plannedNetwork());
    });

    test('refuses an address that serves none, saying where', async () => {
      vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
      await expect(fetchNetwork('https://example.org/data/network.json')).rejects.toThrow('no network at https://example.org/data/network.json: 404');
    });
  });

  describe('fetchBoundary', () => {
    test('takes the outline served, else none: nothing there, or no outline', async () => {
      await expect(fetchBoundary(servedAsData(islandOutline()))).resolves.toEqual(islandOutline());
      await expect(fetchBoundary('data:application/json,not%20an%20outline')).resolves.toBeNull();
      await expect(fetchBoundary('http://127.0.0.1:9/outline.json')).resolves.toBeNull();
    });
  });
});
