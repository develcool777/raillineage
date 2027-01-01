import type { CityVideos } from '@raillineage/parser/video.types';
import type { ChromeLauncher } from '../chrome/chrome.types.ts';

/** One thumbnail's picture: a city's network, today's or as one of its videos ends on it, from the studio, and where it goes. */
export type Thumbnail = {
  /** The city, by its id in the address (`kyiv`). */
  city: string;
  /** One of the city's videos, by its id, its project the plan built on the network and the words; `null` for the network today, in the city's own words. */
  video: string | null;
  /** Where the studio is served. */
  origin: string;
  /** The JPEG written. */
  out: string;
  /** Whether its words are laid over the map: `false` for the map alone, for a design of its own. */
  words: boolean;
};

/** What a thumbnail's page is asked to draw, as its address says it (`thumbnailQueryOf`, `thumbnailAskedOf`): the video it is of, and whether its words are laid over the map. */
export type ThumbnailAsked = Pick<Thumbnail, 'video' | 'words'>;

/** What a `ThumbnailShooter` is made with. */
export type ThumbnailOptions = {
  /** What it says as it goes. */
  report: (line: string) => void;
  /** Starts the browser: the Chrome installed on this machine, on a fresh profile, unless a test gives a stand-in. */
  launch?: ChromeLauncher;
  /** A city's videos, by its id: read from the data by the parser, unless a test gives a stand-in. */
  videosOf?: (city: string) => CityVideos;
};
