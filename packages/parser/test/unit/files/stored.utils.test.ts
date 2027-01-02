import { keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { CITY_LIST_FILE, CITY_PICTURES, PRONUNCIATIONS_FILE } from '../../../src/files/files.constants';
import type { CityFile, StoredCity } from '../../../src/files/files.types';
import { countryFolderOf, fileOf, formatBoundary, listedFolders, projectFileOf, pronunciationsFileOf } from '../../../src/files/files.utils';
import {
  DATA_FOLDER,
  listedCities,
  readBoundary,
  readCity,
  readStory,
  readVideos,
  storedCities,
  storedCity,
  PROJECTS_FOLDER,
  writeBoundary,
  writePicture,
} from '../../../src/files/stored.utils';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { islandOutline } from '../../support/factories/storedFiles.utils';
import { folderApart } from '../../support/folders.utils';
import { planId } from '../../support/ids.utils';

/** Every city kept. */
const STORED = storedCities();

/**
 * One of a city's files, as it is kept.
 *
 * @param city - The city.
 * @param file - Which of its files.
 * @returns Its text.
 */
const textOf = (city: StoredCity, file: CityFile): string => readFileSync(join(city.root, fileOf(city, file)), 'utf8');

/**
 * The test's own network, kept as a city's is, in a data folder of the test's own.
 *
 * @param country - The country's folder it is kept in: the network's own, unless given.
 * @returns The city.
 */
const testCityIn = (country = 'testland'): StoredCity => {
  const city = { root: folderApart(), country, id: 'test' };
  const path = join(city.root, fileOf(city, 'network'));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(plannedNetwork()));
  return city;
};

describe('StoredUtils', () => {
  describe('storedCities', () => {
    test('finds every city kept in the data, by country then city', () => {
      const files = STORED.map(city => fileOf(city, 'network'));
      expect(files.length).toBeGreaterThan(0);
      expect(files).toEqual(files.toSorted((first, second) => first.localeCompare(second)));
      expect(STORED.filter(city => city.root !== DATA_FOLDER)).toEqual([]);
    });

    test('finds a city in a data folder of its own, passing over a file not named for its folder', () => {
      const city = testCityIn();
      writeFileSync(join(city.root, city.country, city.id, 'notes.json'), '{}');
      expect(storedCities(city.root)).toEqual([city]);
    });
  });

  describe('storedCity', () => {
    test('finds a city by its id, and refuses one not kept', () => {
      const first = required(STORED[0], 'a city');
      expect(storedCity(first.id)).toEqual(first);
      expect(() => storedCity('atlantis')).toThrow('no city atlantis');
    });
  });

  describe('readCity', () => {
    test.each(STORED)("$country/$id reads, checked, in its country's folder", city => {
      expect(countryFolderOf(readCity(city).meta.country)).toBe(city.country);
    });

    test("refuses a network kept in another country's folder, and one the parser refuses", () => {
      expect(() => readCity(testCityIn('elsewhere'))).toThrow("elsewhere/test/test.json: its country, Testland, is not its folder's");
      const city = testCityIn();
      const { meta: _meta, ...headless } = plannedNetwork();
      writeFileSync(join(city.root, fileOf(city, 'network')), JSON.stringify(headless));
      expect(() => readCity(city)).toThrow(/meta/);
    });
  });

  describe('readBoundary', () => {
    test.each(STORED)('$country/$id: its outline reads, checked, kept in its layout', city => {
      expect(formatBoundary(required(readBoundary(city) ?? undefined, `${city.id}'s outline`))).toBe(textOf(city, 'boundary'));
    });

    test('reads none for a city with no outline yet', () => {
      expect(readBoundary(testCityIn())).toBeNull();
    });
  });

  describe('readStory', () => {
    const TOLD = STORED.filter(city => existsSync(join(city.root, fileOf(city, 'story'))));

    test.each(TOLD)('$country/$id: its story reads, checked, losing nothing', city => {
      expect(readStory(city)).toEqual(JSON.parse(textOf(city, 'story')));
    });

    test('reads none for a city without one', () => {
      expect(readStory(testCityIn())).toBeNull();
    });
  });

  describe('listedCities', () => {
    test('lists the cities the list names, in its order, each where it is kept', () => {
      const listed = listedCities();
      expect(listed.length).toBeGreaterThan(0);
      expect(listed.map(({ country, id }) => ({ country, id }))).toEqual(listedFolders(JSON.parse(readFileSync(join(DATA_FOLDER, CITY_LIST_FILE), 'utf8'))));
      expect(STORED).toEqual(expect.arrayContaining(listed));
    });

    test('lists a city in a data folder of its own, and none where no list is kept', () => {
      const city = testCityIn();
      expect(listedCities(city.root)).toEqual([]);
      writeFileSync(join(city.root, CITY_LIST_FILE), JSON.stringify({ testland: ['test'] }));
      expect(listedCities(city.root)).toEqual([city]);
    });

    test('refuses a list naming a city kept in no folder, or in another country, and a list the parser refuses', () => {
      const city = testCityIn();
      writeFileSync(join(city.root, CITY_LIST_FILE), JSON.stringify({ testland: ['test', 'atlantis'] }));
      expect(() => listedCities(city.root)).toThrow('cities.json lists testland/atlantis, which keeps no network');
      writeFileSync(join(city.root, CITY_LIST_FILE), JSON.stringify({ elsewhere: ['test'] }));
      expect(() => listedCities(city.root)).toThrow('cities.json lists elsewhere/test, which keeps no network');
      writeFileSync(join(city.root, CITY_LIST_FILE), JSON.stringify({ testland: 'test' }));
      expect(() => listedCities(city.root)).toThrow(/expected array/);
    });
  });

  describe('readVideos', () => {
    /** Every city's folder among the videos'. */
    const FILMED = readdirSync(PROJECTS_FOLDER);

    /**
     * One of a city's videos' files, kept in a videos' folder of the test's own.
     *
     * @param root - The videos' folder.
     * @param file - Its path there.
     * @param kept - What it holds.
     */
    const keep = (root: string, file: string, kept: unknown): void => {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), JSON.stringify(kept));
    };

    test('keeps a folder only for a city kept, by its id', () => {
      expect(FILMED.length).toBeGreaterThan(0);
      expect(FILMED.filter(id => STORED.every(city => city.id !== id))).toEqual([]);
    });

    test.each(STORED.filter(city => FILMED.includes(city.id)))(
      '$country/$id: its videos read, checked against its network, its pronunciations losing nothing',
      city => {
        const { videos, pronunciations } = readVideos(city);
        const kept = readdirSync(join(PROJECTS_FOLDER, city.id)).filter(file => file !== PRONUNCIATIONS_FILE);
        expect(videos.map(video => projectFileOf(city.id, video.id))).toEqual(
          kept.map(file => `${city.id}/${file}`).toSorted((one, other) => one.localeCompare(other)),
        );
        const sounds = join(PROJECTS_FOLDER, pronunciationsFileOf(city.id));
        expect(pronunciations).toEqual(existsSync(sounds) ? JSON.parse(readFileSync(sounds, 'utf8')) : {});
      },
    );

    test("reads a city's videos in their ids' order, each as its project says, with the pronunciations they share", () => {
      const city = testCityIn();
      const root = folderApart();
      keep(root, projectFileOf(city.id, 'test-extension'), { plan: 'extension', narration: ['It runs on to D.'] });
      keep(root, projectFileOf(city.id, 'test-history'), { thumbnail: { hook: 'SINCE 1900' } });
      keep(root, pronunciationsFileOf(city.id), { Test: 'tˈɛst' });
      expect(readVideos(city, root)).toEqual({
        videos: [
          {
            id: 'test-extension',
            plan: planId('extension'),
            narration: ['It runs on to D.'],
            closing: [],
            thumbnail: { title: null, year: null, hook: null },
            youtube: null,
          },
          { id: 'test-history', plan: null, narration: [], closing: [], thumbnail: { title: null, year: null, hook: 'SINCE 1900' }, youtube: null },
        ],
        pronunciations: { Test: 'tˈɛst' },
      });
    });

    test('reads none for a city with no folder among the videos, and a city with only its pronunciations none but them', () => {
      const city = testCityIn();
      const root = folderApart();
      expect(readVideos(city, root)).toEqual({ videos: [], pronunciations: {} });
      keep(root, pronunciationsFileOf(city.id), { Test: 'tˈɛst' });
      expect(readVideos(city, root)).toEqual({ videos: [], pronunciations: { Test: 'tˈɛst' } });
    });

    test('refuses a project its file names no video by, and one the parser refuses, naming the file', () => {
      const city = testCityIn();
      const root = folderApart();
      keep(root, projectFileOf(city.id, 'Test 2070'), {});
      expect(() => readVideos(city, root)).toThrow("test/Test 2070.json: a video's id, its file's name, is lower-case words joined by hyphens");
      const apart = folderApart();
      keep(apart, projectFileOf(city.id, 'test-elsewhere'), { plan: 'elsewhere' });
      expect(() => readVideos(city, apart)).toThrow(/^test\/test-elsewhere\.json: .*plan elsewhere: the city has no such plan/s);
      keep(apart, projectFileOf(city.id, 'test-elsewhere'), {});
      keep(apart, pronunciationsFileOf(city.id), { Test: ' ' });
      expect(() => readVideos(city, apart)).toThrow(/^test\/pronunciations\.json: .*expected string to have >=1 characters/s);
    });
  });

  describe('writeBoundary', () => {
    test('writes an outline in its layout, saying it changed, then that it did not', () => {
      const city = testCityIn();
      expect(writeBoundary(city, islandOutline())).toBe(true);
      expect(textOf(city, 'boundary')).toBe(formatBoundary(islandOutline()));
      expect(readBoundary(city)).toEqual(islandOutline());
      expect(writeBoundary(city, islandOutline())).toBe(false);
    });

    test('refuses an outline the parser would refuse, and writes nothing', () => {
      const city = testCityIn();
      const open = { ...islandOutline(), polygons: [[islandOutline().polygons[0]![0]!.slice(0, -1)]] };
      expect(() => writeBoundary(city, open)).toThrow('expected a closed ring');
      expect(readBoundary(city)).toBeNull();
    });
  });

  describe('writePicture', () => {
    test("writes each picture as drawn, beside the city's network", () => {
      const city = testCityIn();
      const pictures = keysOf(CITY_PICTURES);
      for (const picture of pictures) writePicture(city, picture, new TextEncoder().encode(`${picture} picture`));
      expect(pictures.map(picture => textOf(city, picture))).toEqual(['dark picture', 'light picture', 'social picture']);
    });
  });
});
