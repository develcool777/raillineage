import type { City } from '@raillineage/parser/city.types';
import type { CityVideos } from '@raillineage/parser/video.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { Browser } from 'playwright-core';

/** One thumbnail's picture: a city's network, today's or as one of its videos ends on it, from the app, and where it goes. */
export type Thumbnail = {
  /** The city, by its id in the address (`kyiv`). */
  city: string;
  /** One of the city's videos, by its id, its project the plan built on the network and the words; `null` for the network today, in the city's own words. */
  video: string | null;
  /** Where the app is served. */
  origin: string;
  /** The JPEG written. */
  out: string;
  /** Whether its words are laid over the map: `false` for the map alone, for a design of its own. */
  words: boolean;
};

/** A page's size, in its own pixels (CSS's). */
export type PageSize = { width: number; height: number };

/** A part of the picture, as fractions of its width and height from its left and top. */
export type PictureArea = { left: number; right: number; top: number; bottom: number };

/** Where the map looks: its zoom (MapLibre's, a 512-pixel world at 0) and the point at its centre. */
export type MapFraming = { zoom: number; center: LngLat };

/** A basemap's style as the thumbnail reads it: its layers, each perhaps of a tile layer and with a name to draw. */
export type BasemapStyle = { layers: { 'source-layer'?: string; layout?: Record<string, unknown> }[] };

/** What a `ThumbnailShooter` is made with. */
export type ThumbnailOptions = {
  /** What it says as it goes. */
  report: (line: string) => void;
  /** Starts the browser: the Chrome installed on this machine, unless a test gives a stand-in. */
  launch?: () => Promise<Browser>;
  /** A city's network, by its id: read from the data by the parser, unless a test gives a stand-in. */
  networkOf?: (city: string) => City;
  /** A city's videos, by its id: read from the data by the parser, unless a test gives a stand-in. */
  videosOf?: (city: string) => CityVideos;
};
