import { required } from '@raillineage/utils/required.utils';
import STORED_INDEX from '../../../../data/cities/cities.json' with { type: 'json' };
import type { CityBoundary } from '../format/boundary.types';
import type { CityIndex } from '../format/cities.types';
import type { Network } from '../format/network.types';
import { SERVED_FOLDER } from './files.constants.ts';
import type { CityFile, CityFolder } from './files.types';
import { countryFolderOf, fileOf } from './files.utils.ts';

// The one door for the data in the browser, and the only assertions to a city's files' types
// (`house/served-files`). What the site serves is what the parser read and checked in CI
// (`stored.utils`): trusted here. Parsing it again in a visitor's browser would take the largest city 110
// to 160 ms and put Zod's 97 KB (gzipped) on every page, to catch nothing a build lets through.

/** Every city, in the order the site lists them, as the site is built with the list (bundled from `DATA_FOLDER`'s): checked in CI (`readCityIndex`), trusted here. */
export const CITY_INDEX: CityIndex = STORED_INDEX;

/**
 * A city's folder, from its country as the list names it.
 *
 * @param city - The city's id.
 * @returns Its folder.
 * @throws {Error} For a city not in the list.
 */
const servedFolderOf = (city: string): CityFolder => ({ country: countryFolderOf(required(CITY_INDEX[city], `city ${city}`).country), id: city });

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
 * A city's network, fetched where the site serves it.
 *
 * @param url - Where: the base URL, then `servedAddressOf`'s path.
 * @returns The network.
 * @throws {Error} If nothing is served there.
 */
export const fetchNetwork = async (url: string): Promise<Network> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`no network at ${url}: ${response.status}`);
  return (await response.json()) as Network;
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
