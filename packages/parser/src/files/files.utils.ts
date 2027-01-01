import { slugOf } from '@raillineage/utils/text.utils';
import type { CityBoundary } from '../format/boundary.types';
import type { CityList } from '../format/cities.types';
import { FILE_ENDINGS, PROJECT_ENDING, PRONUNCIATIONS_FILE } from './files.constants.ts';
import type { CityFile, CityFolder } from './files.types';

/**
 * A country's folder among the data.
 *
 * @param country - The country's English name, as a city's network names it.
 * @returns Its folder: the name, lower case, hyphenated (`south-testland`).
 */
export const countryFolderOf = (country: string): string => slugOf(country);

/**
 * Where one of a city's files is kept among the data: in its own folder, in its country's, named after
 * the city.
 *
 * @param city - The city's folder.
 * @param file - Which of its files.
 * @returns Its path there: `<country>/<city>/<city>.json`, `<city>.boundary.json`, `<city>.dark.webp`.
 */
export const fileOf = (city: CityFolder, file: CityFile): string => `${city.country}/${city.id}/${city.id}${FILE_ENDINGS[file]}`;

/**
 * Where one of a city's videos' projects is kept among the videos': in the city's own folder, by its id, named
 * after the video.
 *
 * @param city - The city's id.
 * @param video - The video's id.
 * @returns Its path there: `<city>/<video>.json`.
 */
export const projectFileOf = (city: string, video: string): string => `${city}/${video}${PROJECT_ENDING}`;

/**
 * Where a city's pronunciations are kept among the videos': beside its videos' projects, which share them.
 *
 * @param city - The city's id.
 * @returns Its path there: `<city>/pronunciations.json`.
 */
export const pronunciationsFileOf = (city: string): string => `${city}/${PRONUNCIATIONS_FILE}`;

/**
 * An outline as its file keeps it: a ring to a line, so a change to one is a one-line diff.
 *
 * @param boundary - The outline.
 * @returns The file's text.
 */
export const formatBoundary = (boundary: CityBoundary): string => {
  const polygons = boundary.polygons.map(polygon => {
    const rings = polygon.map(ring => ' '.repeat(6) + JSON.stringify(ring));
    return `    [\n${rings.join(',\n')}\n    ]`;
  });
  return `{\n  "name": ${JSON.stringify(boundary.name)},\n  "source": ${JSON.stringify(boundary.source)},\n  "polygons": [\n${polygons.join(',\n')}\n  ]\n}\n`;
};

/**
 * The cities a list names, each by its folder, in the list's order: each country's cities in turn.
 *
 * @param list - The list of cities.
 * @returns Each city's folder.
 */
export const listedFolders = (list: CityList): CityFolder[] => Object.entries(list).flatMap(([country, ids]) => ids.map(id => ({ country, id })));
