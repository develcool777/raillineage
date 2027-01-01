import type { CityFile, LandingPicture, PictureSize } from './files.types';

/** How each of a city's files is named: the city's id, then this (`<city>.json`, `<city>.boundary.json`, `<city>.dark.webp`). */
export const FILE_ENDINGS: Readonly<Record<CityFile, string>> = {
  network: '.json',
  boundary: '.boundary.json',
  story: '.story.json',
  dark: '.dark.webp',
  light: '.light.webp',
  social: '.social.jpg',
};

/** A city's pictures on the landing page, one a theme, each drawn in its own. */
export const LANDING_PICTURES: readonly LandingPicture[] = ['dark', 'light'];

/** A landing picture's size, CSS pixels: a city card's picture, a little wider than most cards, which crop it. */
export const LANDING_PICTURE_SIZE: PictureSize = { width: 400, height: 170 };

/** A social card's size, CSS pixels: drawn at twice that, 1200 × 630, as link previews want. */
export const SOCIAL_CARD_SIZE: PictureSize = { width: 600, height: 315 };

/** The list of cities, beside the countries' folders. */
export const CITY_LIST_FILE = 'cities.json';

/** How a video's project is named among its city's: its id, then this. */
export const PROJECT_ENDING = '.json';

/** How a city's pronunciations are named, beside its videos' projects, which share them: the one file there no video's. */
export const PRONUNCIATIONS_FILE = 'pronunciations.json';

/** A video's id, its project's file's name: lower-case words joined by hyphens, as an address carries it. */
export const VIDEO_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Where the site serves the data, under its base URL: each file at its place in it (`data/<country>/<city>/<city>.json`). */
export const SERVED_FOLDER = 'data';
