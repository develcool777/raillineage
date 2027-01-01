import { required } from '@raillineage/utils/required.utils';
import STORED_LIST from '../../../../data/cities/cities.json' with { type: 'json' };
import type { CityBoundary } from '../format/boundary.types';
import type { City } from '../format/city.types';
import type { Network } from '../format/network.types';
import type { CityVideos } from '../format/video.types';
import { cityOf } from '../normalise/city.utils.ts';
import { SERVED_FOLDER } from './files.constants.ts';
import type { CityFile, CityFolder } from './files.types';
import { fileOf, listedFolders } from './files.utils.ts';

// The one door for the data in the browser, and the only assertions to a city's files' types
// (`house/served-files`). What the site serves is what the parser read and checked in CI
// (`stored.utils`): trusted here, and made a city as Node makes it (`cityOf`). Parsing it again in a
// visitor's browser would take the largest city 110 to 160 ms and put Zod's 97 KB (gzipped) on every
// page, to catch nothing a build lets through. A city's videos the studio's dev server reads in Node,
// checked as they are asked for (`readVideos`): trusted here as well.

/** Every city the site lists, by its folder, as the site is built with the list (bundled from `DATA_FOLDER`'s): checked in CI (`listedCities`), trusted here. */
const LISTED: CityFolder[] = listedFolders(STORED_LIST);

/**
 * A city's folder, as the list names it.
 *
 * @param city - The city's id.
 * @returns Its folder.
 * @throws {Error} For a city not in the list.
 */
const servedFolderOf = (city: string): CityFolder =>
  required(
    LISTED.find(folder => folder.id === city),
    `city ${city}`,
  );

/**
 * Where the site serves one of a city's files, under its base URL.
 *
 * @param city - The city's id.
 * @param file - Which of its files.
 * @returns Its path, relative to the base URL: `data/<country>/<city>/<city>.json`, `<city>.dark.webp`.
 * @throws {Error} For a city not in the list.
 */
export const servedAddressOf = (city: string, file: CityFile): string => `${SERVED_FOLDER}/${fileOf(servedFolderOf(city), file)}`;

/**
 * A city's network, fetched where the site serves it and made a city (`City`), as Node reads it.
 *
 * @param url - Where: the base URL, then `servedAddressOf`'s path.
 * @returns The city.
 * @throws {Error} If nothing is served there.
 */
export const fetchCity = async (url: string): Promise<City> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`no network at ${url}: ${response.status}`);
  return cityOf((await response.json()) as Network);
};

/**
 * A city's outline, fetched where the site serves it.
 *
 * @param url - Where: the base URL, then `servedAddressOf`'s path.
 * @returns The outline, or `null` where none is served or it cannot be fetched.
 */
export const fetchBoundary = async (url: string): Promise<CityBoundary | null> => {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    return (await response.json()) as CityBoundary;
  } catch {
    return null;
  }
};

/**
 * A city's videos, fetched where the studio's dev server answers them, read and checked there as they are asked
 * for (`readVideos`), so as the parser reads them in Node.
 *
 * @param url - Where: the studio's route for them, then the city's id.
 * @returns Its videos, and how the voice says their names.
 * @throws {Error} If none are answered there, saying why, as the answer does.
 */
export const fetchVideos = async (url: string): Promise<CityVideos> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`no videos at ${url}: ${response.status} ${await response.text()}`);
  return (await response.json()) as CityVideos;
};
