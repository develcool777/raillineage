import { CITY_PICTURES } from '@raillineage/parser/files.constants';
import type { StoredCity } from '@raillineage/parser/files.types';
import { fileOf } from '@raillineage/parser/files.utils';
import { listedCities } from '@raillineage/parser/stored.utils';
import { keysOf } from '@raillineage/utils/collection.utils';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { STUDIO_ORIGIN } from '~/node/chrome/chrome.constants';
import { picturePagePathOf, picturesAskedOf } from '~/node/pictures/pictures.utils';

/** Two cities listed, each where it is kept. */
const LISTED: StoredCity[] = [
  { root: '/data', country: 'ukraine', id: 'kyiv' },
  { root: '/data', country: 'portugal', id: 'lisbon' },
];

describe('PicturesUtils', () => {
  describe('picturesAskedOf', () => {
    test("asks for every city listed's pictures, or the one named's, from the studio run by pnpm studio, or the origin given", () => {
      expect(picturesAskedOf([], LISTED)).toEqual({ cities: LISTED, origin: STUDIO_ORIGIN });
      expect(picturesAskedOf(['lisbon', '--origin', 'http://localhost:5182/lisbon/'], LISTED)).toEqual({
        cities: [LISTED[1]],
        origin: 'http://localhost:5182',
      });
    });

    test('refuses more than one city, a city not listed, and an option it does not know', () => {
      expect(() => picturesAskedOf(['kyiv', 'lisbon'], LISTED)).toThrow('name one city, or none for every city listed');
      expect(() => picturesAskedOf(['atlantis'], LISTED)).toThrow("atlantis is not a city the site lists: its pictures are the site's, drawn once it lists it");
      expect(() => picturesAskedOf(['kyiv', '--theme', 'dark'], LISTED)).toThrow("Unknown option '--theme'");
    });
  });

  describe('picturePagePathOf', () => {
    test("finds each of a city's pictures in the studio, by the city and the picture", () => {
      expect(keysOf(CITY_PICTURES).map(picture => picturePagePathOf('kyiv', picture))).toEqual([
        '/kyiv/picture/dark',
        '/kyiv/picture/light',
        '/kyiv/picture/social',
      ]);
    });
  });

  describe('every city listed', () => {
    test.each(listedCities())("$id has its pictures drawn, the landing's in each theme and its social card (pnpm data:pictures <city>)", city => {
      // A picture drawn of nothing, the basemap's background alone, is a kilobyte or so.
      const undrawn = keysOf(CITY_PICTURES).filter(picture => (statSync(join(city.root, fileOf(city, picture)), { throwIfNoEntry: false })?.size ?? 0) <= 2048);
      expect(undrawn).toEqual([]);
    });
  });
});
