import { slugOf } from '@raillineage/utils/text.utils';
import type { CityBoundary } from '../format/boundary.types';
import type { CityIndex } from '../format/cities.types';
import { FILE_ENDINGS } from './files.constants.ts';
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
 * The list of cities as its file keeps it: a city to a line, so it diffs city by city.
 *
 * @param index - Every city, summed up, in the list's order.
 * @returns The file's text.
 */
export const formatCityIndex = (index: CityIndex): string =>
  `{\n${Object.entries(index)
    .map(([city, entry]) => `  ${JSON.stringify(city)}: ${JSON.stringify(entry)}`)
    .join(',\n')}\n}\n`;
