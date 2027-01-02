import type { CityPicture, StoredCity } from '@raillineage/parser/files.types';
import { parseArgs } from 'node:util';
import { originOf } from '../chrome/chrome.utils.ts';
import type { PicturesAsked } from './pictures.types.ts';

/**
 * What the command's arguments ask for.
 *
 * @param args - The arguments after the command: a city, or none, then its options.
 * @param listed - The cities the site lists, each where it is kept (`listedCities`).
 * @returns The city named's pictures, or every city listed's; from the studio run by `pnpm studio`, unless `--origin` says.
 * @throws {Error} For more than one city, a city not listed, an option it does not know, or an origin it cannot read.
 */
export const picturesAskedOf = (args: string[], listed: StoredCity[]): PicturesAsked => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { origin: { type: 'string' } } });
  if (positionals.length > 1) throw new Error('name one city, or none for every city listed');
  const origin = originOf(values.origin);
  const [id] = positionals;
  if (id === undefined) return { cities: listed, origin };
  const city = listed.find(each => each.id === id);
  if (!city) throw new Error(`${id} is not a city the site lists: its pictures are the site's, drawn once it lists it`);
  return { cities: [city], origin };
};

/**
 * Where one of a city's pictures is in the studio: the page its command draws it from.
 *
 * @param city - The city, by its id.
 * @param picture - Which of its pictures.
 * @returns Its path (`/kyiv/picture/dark`).
 */
export const picturePagePathOf = (city: string, picture: CityPicture): string => `/${encodeURIComponent(city)}/picture/${picture}`;
