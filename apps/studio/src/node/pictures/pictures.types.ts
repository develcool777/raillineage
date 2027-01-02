import type { StoredCity } from '@raillineage/parser/files.types';
import type { ChromeLauncher } from '../chrome/chrome.types.ts';

/** The pictures the command is asked to draw: the cities they are of, each where it is kept, and where the studio is served. */
export type PicturesAsked = { cities: StoredCity[]; origin: string };

/** What a `PictureTaker` is made with. */
export type PictureOptions = {
  /** What it says as it goes. */
  report: (line: string) => void;
  /** Starts the browser: the Chrome installed on this machine, on a fresh profile, unless a test gives a stand-in. */
  launch?: ChromeLauncher;
};
