import type { Theme } from '@raillineage/engine/facts.types';
import type { CityPicture } from '@raillineage/parser/files.types';

/** The theme each of a city's pictures is drawn in: a landing picture in its own, the social card dark. */
export const PICTURE_THEMES: Readonly<Record<CityPicture, Theme>> = { dark: 'dark', light: 'light', social: 'dark' };

/** Room kept clear round the network's track in a picture, CSS pixels. */
export const PICTURE_PADDING = 18;

/** The deepest a picture zooms, for a network of one short line. */
export const PICTURE_MAX_ZOOM = 15;
