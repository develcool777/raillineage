import type { FilmStep } from '@raillineage/map/film.types';
import type { ViewMode } from '@raillineage/map/transitMap.types';
import type { City } from '@raillineage/parser/city.types';
import type { CityVideos } from '@raillineage/parser/video.types';

/**
 * Which video it is: the whole one, in a wide frame, the camera close in on what plays, the network's
 * numbers after it and a plan if asked; or a Short, in a tall frame, its history alone played through
 * in under a minute with the whole network in view (`videoCutOf`).
 */
export type VideoCut = 'full' | 'short';

/**
 * How a video plays on the page's clock, once started: where it stood at a moment of the clock, and whether
 * it plays on from there or stands still. Started, played, paused or stood at a time, it is set afresh
 * (`videoSecondsOf` reads its time from it).
 */
export type VideoPlayback = {
  /** The page's clock then, ms. */
  since: number;
  /** Where the video stood then, seconds into it. */
  seconds: number;
  /** Whether it plays on from there. */
  playing: boolean;
};

/** The video's size, pixels: what the camera keeps room in. */
export type VideoSize = { width: number; height: number };

/** Room the video keeps clear at the map's edges, for what lies over it: pixels, or shares of its size. */
export type VideoPadding = { top: number; bottom: number; left: number; right: number };

/** Where the video is, as each frame shows it, what `videoLayersOf` works out what shows from: its time, whether it is seen tilted, and the change captioned. */
export type VideoMoment = {
  /** Seconds into the video. */
  seconds: number;
  /** Whether the map is seen in 3D while it plays, as asked. */
  tilted: boolean;
  /** The change last captioned, kept while its caption fades out; `null` for none. */
  captioned: FilmStep | null;
};

/**
 * How much of each piece over the map shows, 0 to 1 (`VideoPiece`), the haze and a caption with them; and
 * how far the map is dimmed (`dim`), 0 to 1 of `OUTRO_DIM`.
 */
export type VideoLayers = {
  title: number;
  planIntro: number;
  minimap: number;
  haze: number;
  date: number;
  totals: number;
  caption: number;
  end: number;
  planEnd: number;
  dim: number;
};

/** What a video is asked to show, as its address says it: which of its city's videos, the view, the speed. */
export type VideoAsked = {
  /** The video, by its id among its city's (`CityVideo.id`), its project what it plays and says; `null` for none, its history alone. */
  video: string | null;
  /** In 3D, or flat. */
  view: ViewMode;
  /** How fast the history plays. */
  speed: number;
};

/**
 * What a video opens with: the city's network and its videos, the frame's size, where its outline is served, and
 * what its address asks it to show (`videoProjectOf`).
 */
export type VideoOpening = { network: City; videos: CityVideos; size: VideoSize; outline: string; asked: VideoAsked };
