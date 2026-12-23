import type { NetworkFacts } from '@raillineage/network/facts.service';
import type { PlanInfo } from '@raillineage/network/facts.types';
import type { ViewMode } from '@raillineage/renderer/transitMap.types';
import type { CityBoundary } from '@raillineage/schema/boundary.types';
import type { Network } from '@raillineage/schema/network.types';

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
 * between the panels, its coverage drawn; flat beside a plan's end card; or, in a Short, flat, the
 * whole network in a tall frame, the camera still while it plays.
 */
export type VideoFraming = 'closeUp' | 'opening' | 'playing' | 'whole' | 'insights' | 'ending' | 'timelapse';

/**
 * One beat of a video's script: its scene, the plan laid on the network, how the map is seen, and how
 * fast it plays, times the speed asked (`VIDEO_PLAN_PACE` for a plan's, else 1).
 */
export type VideoBeat = { scene: VideoScene; plan: PlanInfo | null; framing: VideoFraming; pace: number };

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
  /** How long since the change captioned was shown, ms. */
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
  year: number;
  totals: number;
  caption: number;
  end: number;
  dim: number;
};

/** What a video opens with: the city's network, the frame's size, how the map is seen, where its outline is served, and the plan its address names. */
export type VideoOpening = {
  network: Network;
  size: VideoSize;
  viewMode: ViewMode;
  /** How fast the history plays, as the address asks (`videoSpeedOf`). */
  speed: number;
  outline: string;
  /** The plan the address names, to play and end on if the network has it; `null` for none. */
  plan: string | null;
};

/** What the map is given in a video: the network shown, at the frame's size, seen as the beat asks. */
export type VideoMapInput = {
  /** The network shown: the city's today, or with the plan playing. */
  facts: NetworkFacts;
  size: VideoSize;
  /** How the video was asked to be seen, while it plays. */
  viewMode: ViewMode;
  /** How fast the beat plays: the speed asked, times its pace. */
  speed: number;
  /** How long each change is held at least, real seconds by its index, for its sentence to be said (`leastStepSecondsOf`). */
  leastStepSeconds: Readonly<Record<number, number>>;
  framing: VideoFraming;
  /** The city's outline, coverage's; `null` for none (yet). */
  boundary: CityBoundary | null;
};

/** What a video is asked to show, as its address says it: the plan after its history, the view, the speed. */
export type VideoAsked = {
  /** The plan, by its id; `null` for none. */
  plan: string | null;
  /** In 3D, or flat. */
  view: ViewMode;
  /** How fast the history plays. */
  speed: number;
};
