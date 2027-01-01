import { existsSync, globSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CityBoundary } from '../format/boundary.types';
import type { City } from '../format/city.types';
import type { CityStory } from '../format/story.types';
import type { CityVideos } from '../format/video.types';
import { parseBoundary } from '../validation/boundary.schema.ts';
import { parseCityList } from '../validation/cities.schema.ts';
import { parseCity } from '../validation/network.schema.ts';
import { parseProject, parsePronunciations } from '../validation/project.schema.ts';
import { parseStory } from '../validation/story.schema.ts';
import { CITY_LIST_FILE, FILE_ENDINGS, PROJECT_ENDING, PRONUNCIATIONS_FILE, VIDEO_ID } from './files.constants.ts';
import type { CityFile, CityPicture, StoredCity } from './files.types';
import { countryFolderOf, fileOf, formatBoundary, listedFolders, projectFileOf, pronunciationsFileOf } from './files.utils.ts';

// The one door for the data in Node: the commands, the tests, the studio and the site's build read every
// file here, checked, and the commands write here, checked, so nothing written is refused when it is read.
// The list of cities, and the videos' projects, are written by hand alone.

/**
 * The folder the cities are kept in, the repository's `data/cities/`: each country's folder, each of its
 * cities' in it, and the list of cities beside them. The one path to it in Node: whatever else needs it (the
 * site serving it) asks here; the browser's list of cities is bundled from the same folder (`served.utils`).
 */
export const DATA_FOLDER = fileURLToPath(new URL('../../../../data/cities/', import.meta.url));

/**
 * The folder the videos' projects are kept in, the repository's `data/videos/`: a folder a city, by its id,
 * holding its videos' projects and the pronunciations they share. The studio's alone: the site serves none of it.
 */
export const PROJECTS_FOLDER = fileURLToPath(new URL('../../../../data/videos/', import.meta.url));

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
 * One of the videos' files, read and checked, the file named in what is refused.
 *
 * @param root - The videos' folder.
 * @param file - Its path there.
 * @param parse - The check it must pass, which types it.
 * @returns What it holds, typed.
 * @throws {Error} What the parser refused in it, after its path.
 */
const readVideoFile = <Kept>(root: string, file: string, parse: (input: unknown) => Kept): Kept => {
  try {
    return parse(JSON.parse(readFileSync(join(root, file), 'utf8')));
  } catch (error) {
    throw new Error(`${file}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
};

/**
 * A city's videos: each project kept in its folder among the videos', read, checked against the city's network
 * and made a video (`CityVideo`), in their ids' order; and how the voice says the names they say.
 *
 * @param city - The city kept.
 * @param root - The videos' folder: the repository's, unless given.
 * @returns Its videos and their pronunciations; none of either for a city with no folder there, or none kept in it.
 * @throws {Error} For a project whose file's name is no video's id, or a file the parser refuses, saying which and why.
 */
export const readVideos = (city: StoredCity, root: string = PROJECTS_FOLDER): CityVideos => {
  const folder = join(root, city.id);
  const kept = existsSync(folder) ? readdirSync(folder).filter(file => file.endsWith(PROJECT_ENDING) && file !== PRONUNCIATIONS_FILE) : [];
  const ids = kept.map(file => file.slice(0, -PROJECT_ENDING.length)).toSorted((one, other) => one.localeCompare(other));
  const misnamed = ids.find(id => !VIDEO_ID.test(id));
  if (misnamed !== undefined) throw new Error(`${projectFileOf(city.id, misnamed)}: a video's id, its file's name, is lower-case words joined by hyphens`);
  const pronunciations = existsSync(join(root, pronunciationsFileOf(city.id))) ? readVideoFile(root, pronunciationsFileOf(city.id), parsePronunciations) : {};
  if (ids.length === 0) return { videos: [], pronunciations };
  const network = readCity(city);
  return { videos: ids.map(id => readVideoFile(root, projectFileOf(city.id, id), input => parseProject(input, network, id))), pronunciations };
};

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
