import { CITY_PICTURES, PICTURE_SCALE } from '@raillineage/parser/files.constants';
import type { StoredCity } from '@raillineage/parser/files.types';
import { fileOf } from '@raillineage/parser/files.utils';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { chromeWith } from '@test/support/chrome.utils';
import { PICTURE_QUALITY } from '~/node/pictures/pictures.constants';
import { PictureTaker } from '~/node/pictures/pictures.service';

/** Where the studio is served, for the test. */
const ORIGIN = 'http://localhost:5181';

/** What Chrome takes of a page, as the stand-in has it: 2 KB. */
const PICTURE = Buffer.alloc(2048, 7);

/**
 * Cities kept in a data folder of the test's own, each in its own folder, gone after it.
 *
 * @param ids - Their ids.
 * @returns Each, where it is kept.
 */
const citiesApart = (...ids: string[]): StoredCity[] => {
  const root = mkdtempSync(join(tmpdir(), 'raillineage-pictures-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  return ids.map(id => {
    mkdirSync(join(root, 'testland', id), { recursive: true });
    return { root, country: 'testland', id };
  });
};

/**
 * A taker with a stand-in Chrome, the studio served unless told.
 *
 * @param behaviour - The stand-in Chrome's, a still unless told.
 * @param served - Whether the studio answers.
 * @returns The taker, its Chrome's stand-in, and what it said.
 */
const takerWith = (behaviour: Parameters<typeof chromeWith>[0] = {}, served = true) => {
  vi.stubGlobal('fetch', () => (served ? Promise.resolve(new Response()) : Promise.reject(new TypeError('fetch failed'))));
  const standIn = chromeWith({ still: true, picture: PICTURE, ...behaviour });
  const said: string[] = [];
  const taker = new PictureTaker({
    launch: standIn.launch,
    report: line => {
      said.push(line);
    },
  });
  return { taker, ...standIn, said };
};

describe('PictureTaker', () => {
  test("draws each kind of picture in a Chrome of its own, its window the picture's size at the pictures' scale, and writes each city's in its file's format beside its network", async () => {
    const cities = citiesApart('test', 'other');
    const { taker, seen, said } = takerWith();
    await taker.draw({ cities, origin: ORIGIN });
    const landing = { viewport: { ...CITY_PICTURES.dark.size, scale: PICTURE_SCALE }, profile: null };
    expect(seen.setups).toEqual([landing, landing, { viewport: { ...CITY_PICTURES.social.size, scale: PICTURE_SCALE }, profile: null }]);
    expect(seen.loads).toEqual(['dark', 'light', 'social'].flatMap(picture => cities.map(city => `${ORIGIN}/${city.id}/picture/${picture}`)));
    expect(seen.shotOptions).toEqual(
      ['webp', 'webp', 'webp', 'webp', 'jpeg', 'jpeg'].map(format => expect.objectContaining({ format, quality: PICTURE_QUALITY })),
    );
    expect(seen.shotsUndrawn).toBe(0);
    for (const city of cities)
      for (const picture of ['dark', 'light', 'social'] as const) expect(readFileSync(join(city.root, fileOf(city, picture)))).toEqual(PICTURE);
    expect(said).toEqual(['test dark: 2 KB', 'other dark: 2 KB', 'test light: 2 KB', 'other light: 2 KB', 'test social: 2 KB', 'other social: 2 KB']);
    expect(seen.closes).toBe(3);
  });

  test('says where its pages should be served, and starts no Chrome, when nothing serves them', async () => {
    const { taker, launch } = takerWith({}, false);
    await expect(taker.draw({ cities: citiesApart('test'), origin: ORIGIN })).rejects.toThrow(
      `nothing serves the studio at ${ORIGIN}: start it, or give another origin`,
    );
    expect(launch).not.toHaveBeenCalled();
  });

  test('closes Chrome, and writes nothing, when a page cannot be loaded', async () => {
    const [city] = citiesApart('test');
    const { taker, seen } = takerWith({ fails: new Error('net::ERR_ABORTED') });
    await expect(taker.draw({ cities: [city!], origin: ORIGIN })).rejects.toThrow('net::ERR_ABORTED');
    expect(seen.closes).toBe(1);
    expect(existsSync(join(city!.root, fileOf(city!, 'dark')))).toBe(false);
  });

  test('says what its page throws, as it throws it', async () => {
    const { taker, said, throwInPage } = takerWith({ onFrame: () => throwInPage('WebGL2 is not supported') });
    await taker.draw({ cities: citiesApart('test'), origin: ORIGIN });
    expect(said[0]).toBe('picture page: WebGL2 is not supported');
  });
});
