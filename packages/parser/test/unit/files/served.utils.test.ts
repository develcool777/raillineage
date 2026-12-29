import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import { SERVED_FOLDER } from '../../../src/files/files.constants';
import type { CityFile } from '../../../src/files/files.types';
import { fileOf } from '../../../src/files/files.utils';
import { fetchBoundary, fetchCity, servedAddressOf } from '../../../src/files/served.utils';
import { DATA_FOLDER, listedCities } from '../../../src/files/stored.utils';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { islandOutline } from '../../support/factories/storedFiles.utils';
import { asCity } from '../../support/ids.utils';

/** Every city the site lists, where it is kept: as the parser reads the list in Node, checked. */
const LISTED = listedCities();

/** Each file every city listed keeps; a story only some do. */
const KEPT_BY_EVERY_CITY: CityFile[] = ['network', 'boundary', 'dark', 'light', 'social'];

/**
 * A file as a URL of its own, so a fetch reads it with no server.
 *
 * @param file - The file's contents.
 * @returns The URL.
 */
const servedAsData = (file: unknown): string => `data:application/json,${encodeURIComponent(JSON.stringify(file))}`;

describe('ServedUtils', () => {
  describe('servedAddressOf', () => {
    test("serves each listed city's files at their place in the data, under data/, as the list the browser is built with names it", () => {
      expect(LISTED.length).toBeGreaterThan(0);
      for (const city of LISTED)
        for (const file of [...KEPT_BY_EVERY_CITY, 'story'] as const) expect(servedAddressOf(city.id, file)).toBe(`${SERVED_FOLDER}/${fileOf(city, file)}`);
    });

    test.each(LISTED)('$country/$id: keeps its network, outline and pictures where they are served', city => {
      expect(KEPT_BY_EVERY_CITY.filter(file => !existsSync(join(DATA_FOLDER, fileOf(city, file))))).toEqual([]);
    });

    test('refuses a city not in the list', () => {
      expect(() => servedAddressOf('atlantis', 'network')).toThrow('atlantis');
    });
  });

  describe('fetchCity', () => {
    test('takes the network served, made a city as Node makes it', async () => {
      await expect(fetchCity(servedAsData(plannedNetwork()))).resolves.toEqual(asCity(plannedNetwork()));
    });

    test('refuses an address that serves none, saying where', async () => {
      vi.stubGlobal('fetch', async () => new Response('', { status: 404 }));
      await expect(fetchCity('https://example.org/data/network.json')).rejects.toThrow('no network at https://example.org/data/network.json: 404');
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
