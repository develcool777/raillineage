import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CityBoundary } from '../format/boundary.types';
import type { City } from '../format/city.types';
import type { CityStory } from '../format/story.types';
import { parseBoundary } from '../validation/boundary.schema.ts';
import { parseCityList } from '../validation/cities.schema.ts';
import { parseCity } from '../validation/network.schema.ts';
import { parseStory } from '../validation/story.schema.ts';
import { CITY_LIST_FILE, FILE_ENDINGS } from './files.constants.ts';
import type { CityFile, CityPicture, StoredCity } from './files.types';
import { countryFolderOf, fileOf, formatBoundary, listedFolders } from './files.utils.ts';

// The one door for the data in Node: the commands, the tests, the video's thumbnail and the site's build
// read every file here, checked, and the commands write here, checked, so nothing written is refused when
// it is read. The list of cities is written by hand alone.

/**
 * The folder the cities are kept in, the repository's `data/cities/`: each country's folder, each of its
 * cities' in it, and the list of cities beside them. The one path to it in Node: whatever else needs it (the
 * site serving it) asks here; the browser's list of cities is bundled from the same folder (`served.utils`).
 */
export const DATA_FOLDER = fileURLToPath(new URL('../../../../data/cities/', import.meta.url));

/**
 * Every city kept, by country then city: each folder that holds a network named after it.
 *
 * @param root - The data's folder: the repository's, unless given.
 * @returns Each city, and where it is kept.
 */
export const storedCities = (root: string = DATA_FOLDER): StoredCity[] =>
  globSync(`*/*/*${FILE_ENDINGS.network}`, { cwd: root })
    .map(path => path.split('/'))
    .filter(([, id, file]) => file === `${id}${FILE_ENDINGS.network}`)
    .map(([country = '', id = '']) => ({ root, country, id }))
    .toSorted((first, second) => fileOf(first, 'network').localeCompare(fileOf(second, 'network')));

/**
 * A city kept, by its id.
 *
 * @param id - The city's id: its folder's name.
 * @param root - The data's folder: the repository's, unless given.
 * @returns The city, and where it is kept.
 * @throws {Error} For no city with the id.
 */
export const storedCity = (id: string, root: string = DATA_FOLDER): StoredCity => {
  const city = storedCities(root).find(each => each.id === id);
  if (!city) throw new Error(`no city ${id}`);
  return city;
};

/**
 * Where one of a city's files is on disk.
 *
 * @param city - The city.
 * @param file - Which of its files.
 * @returns Its path.
 */
const pathOf = (city: StoredCity, file: CityFile): string => join(city.root, fileOf(city, file));

/**
 * A JSON file, read and checked, where there is one.
 *
 * @param path - Where it is.
 * @param parse - The check it must pass, which types it.
 * @returns What it holds, typed; `null` where there is no such file.
 */
const readIfKept = <Kept>(path: string, parse: (input: unknown) => Kept): Kept | null =>
  existsSync(path) ? parse(JSON.parse(readFileSync(path, 'utf8'))) : null;

/**
 * A city's network, read, checked and made a city (`City`): what everything past the parser reads of it.
 *
 * @param city - The city kept.
 * @returns It.
 * @throws Zod's error, if the parser refuses the file.
 * @throws {Error} If the city has no network, or its network names another country than its folder's.
 */
export const readCity = (city: StoredCity): City => {
  const read = parseCity(JSON.parse(readFileSync(pathOf(city, 'network'), 'utf8')));
  if (countryFolderOf(read.meta.country) !== city.country)
    throw new Error(`${fileOf(city, 'network')}: its country, ${read.meta.country}, is not its folder's`);
  return read;
};

/**
 * A city's outline, read and checked.
 *
 * @param city - The city.
 * @returns Its outline, or `null` for a city with none yet.
 * @throws Zod's error, if the parser refuses the file.
 */
export const readBoundary = (city: StoredCity): CityBoundary | null => readIfKept(pathOf(city, 'boundary'), parseBoundary);

/**
 * A city's story, read and checked.
 *
 * @param city - The city.
 * @returns Its story, or `null` for a city with none: not every city has one.
 * @throws Zod's error, if the parser refuses the file.
 */
export const readStory = (city: StoredCity): CityStory | null => readIfKept(pathOf(city, 'story'), parseStory);

/**
 * Every city the site lists, in the menu's order, each where it is kept: the list of cities, read and checked, and each
 * city it names found in the folder it names.
 *
 * @param root - The data's folder: the repository's, unless given.
 * @returns Each city listed, in the list's order; none where no list is kept.
 * @throws Zod's error, if the parser refuses the list.
 * @throws {Error} For a city listed but not kept there, in its country's folder, with its network.
 */
export const listedCities = (root: string = DATA_FOLDER): StoredCity[] => {
  const kept = storedCities(root);
  return listedFolders(readIfKept(join(root, CITY_LIST_FILE), parseCityList) ?? {}).map(folder => {
    const city = kept.find(each => each.country === folder.country && each.id === folder.id);
    if (!city) throw new Error(`${CITY_LIST_FILE} lists ${folder.country}/${folder.id}, which keeps no network`);
    return city;
  });
};

/**
 * Writes a city's outline, checked, in its file's layout, beside its network.
 *
 * @param city - The city.
 * @param boundary - Its outline.
 * @returns Whether the file changed: `false` where it held this outline already.
 * @throws Zod's error, if the parser refuses the outline: then nothing is written.
 */
export const writeBoundary = (city: StoredCity, boundary: CityBoundary): boolean => {
  const path = pathOf(city, 'boundary');
  const text = formatBoundary(parseBoundary(boundary));
  if (existsSync(path) && readFileSync(path, 'utf8') === text) return false;
  writeFileSync(path, text);
  return true;
};

/**
 * Writes one of a city's pictures, as drawn, beside its network.
 *
 * @param city - The city.
 * @param picture - Which picture.
 * @param bytes - The picture's file.
 */
export const writePicture = (city: StoredCity, picture: CityPicture, bytes: Uint8Array): void => {
  writeFileSync(pathOf(city, picture), bytes);
};
