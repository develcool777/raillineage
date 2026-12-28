import type { CityFile } from './files.types';

/** How each of a city's files is named: the city's id, then this (`<city>.json`, `<city>.boundary.json`, `<city>.dark.webp`). */
export const FILE_ENDINGS: Readonly<Record<CityFile, string>> = {
  network: '.json',
  boundary: '.boundary.json',
  story: '.story.json',
  dark: '.dark.webp',
  light: '.light.webp',
  social: '.social.jpg',
};

/** The list of cities, beside the countries' folders. */
export const CITY_INDEX_FILE = 'cities.json';

/** Where the site serves the data, under its base URL: each file at its place in it (`data/<country>/<city>/<city>.json`). */
export const SERVED_FOLDER = 'data';
