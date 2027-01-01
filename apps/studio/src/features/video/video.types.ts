import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { PlanInfo } from '@raillineage/engine/facts.types';
import type { ViewMode } from '@raillineage/map/transitMap.types';
import type { City } from '@raillineage/parser/city.types';
import type { Narration } from '~/features/video/voice/voice.types';

/**
 * What a moment of the video is: loading its map, ready to start, its title, the history playing; the
 * whole network; its numbers round it; the plan playing, if it has one; its end card; its outro, the
 * network alone and dimmed, for YouTube's end screen; then over.
 */
export type VideoScene = 'loading' | 'ready' | 'title' | 'history' | 'insights' | 'plan' | 'overview' | 'end' | 'outro' | 'done';

/**
 * Which video it is: the whole one, in a wide frame, the camera close in on what plays, the network's
 * numbers after it and a plan if asked; or a Short, in a tall frame, its history alone played through
 * in under a minute with the whole network in view (`videoCutOf`).
 */
export type VideoCut = 'full' | 'short';

/**
 * How the map is seen in a beat: as asked, close in at the network's heart; flat, the whole network
 * filling the frame, the title over it; as asked, following what plays; flat, the whole network; flat
 * between the panels, its coverage drawn; flat after a plan, risen to from its last change without a
 * cut, the whole network beside room for its end card (`finale`); or, in a Short, flat, the whole network in a
 * tall frame, the camera still while it plays.
 */
export type VideoFraming = 'closeUp' | 'opening' | 'playing' | 'whole' | 'insights' | 'finale' | 'timelapse';

/**
 * One beat of a video's script: its scene, the plan laid on the network, how the map is seen, and how
 * fast it plays, times the speed asked (`VIDEO_PLAN_PACE` for a plan's, else 1).
 */
export type VideoBeat = { scene: VideoScene; plan: PlanInfo | null; framing: VideoFraming; pace: number };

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

/** Where the video is, as each frame shows it: what `videoLayersOf` works out what shows from. */
export type VideoMoment = {
  scene: VideoScene;
  cut: VideoCut;
  /** Whether a plan is laid on the network. */
  planned: boolean;
  /** Whether the map is seen in 3D while it plays, as asked. */
  tilted: boolean;
  /** How long the scene has shown, ms. */
  elapsed: number;
  /** How long since the change captioned was shown, ms; 0 for none captioned. */
  sinceCaption: number;
  /** How long since its caption went, ms, or `null` while it shows. */
  sinceCaptionGone: number | null;
};

/** How much of each piece over the map shows, 0 to 1; and how far the map is dimmed (`dim`), 0 to 1 of `OUTRO_DIM`. */
export type VideoLayers = {
  title: number;
  planIntro: number;
  minimap: number;
  haze: number;
  date: number;
  totals: number;
  caption: number;
  end: number;
  dim: number;
};

/** What a video opens with: the city's network, the frame's size, how the map is seen, where its outline is served, and the plan its address names. */
export type VideoOpening = {
  network: City;
  size: VideoSize;
  viewMode: ViewMode;
  /** How fast the history plays, as the address asks (`videoAskedOf`): a Short's as fast as fits it in (`videoFilmOf`). */
  speed: number;
  outline: string;
  /** The plan the address names, to play and end on if the network has it; `null` for none. */
  plan: string | null;
};

/** The networks a video shows (`videoShotsOf`): the city's as built, and with the plan it plays laid on it, `null` for none. */
export type VideoNetworks = { built: NetworkFacts; planned: NetworkFacts | null };

/** What a video says: over its plan (`PlanInfo.narration`), and over its end card (`PlanInfo.closing`), each as it says it (`narrationOf`). */
export type VideoSaid = { narration: Narration; closing: Narration };

/** What a video is asked to show, as its address says it: the plan after its history, the view, the speed. */
export type VideoAsked = {
  /** The plan, by its id; `null` for none. */
  plan: string | null;
  /** In 3D, or flat. */
  view: ViewMode;
  /** How fast the history plays. */
  speed: number;
};
