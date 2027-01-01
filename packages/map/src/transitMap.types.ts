import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type {
  ChangeInfo,
  CoverageDistance,
  CoverageInfo,
  Moment,
  Names,
  NetworkStats,
  Playhead,
  ReachInfo,
  RouteInfo,
  StationChange,
  StationStatus,
  Theme,
} from '@raillineage/engine/facts.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import type { Map as MapLibreMap, MapOptions } from 'maplibre-gl';

/** `follow` goes to each change and frames it, as close as it fits; `overview` the change plus the network so far; `free` leaves the camera alone. */
export type CameraMode = 'follow' | 'overview' | 'free';

/** How the map is seen: flat from above, or tilted in 3D, the city's buildings standing as the camera comes down. */
export type ViewMode = '2d' | '3d';

/** Room around the map's edges that the camera keeps clear, in pixels. */
export type Padding = { top: number; bottom: number; left: number; right: number };

/** Where the map looks. */
export type MapView = { center: LngLat; zoom: number };

/**
 * The words the map draws, the app's to say: the map holds none of its own. Each is a function of what
 * the network answers, so it draws the words for whatever it shows.
 */
export type MapText = {
  /** A station's names as its label shows them, a card's, a route's stop's or a reach's: the one leading as `name`, the others after it, in order. */
  names: (names: Names) => Names;
  /** What a station is, where it is not simply served, under its names: its lines by their own short names, as `lineName` gives them. */
  status: (status: StationStatus, lineName: (line: LineId) => string) => string;
  /** Track closed for a spell, on its pill: until the day it is back (`Infinity` while nobody has said). */
  closed: (until: number) => string;
  /** What a change does to a station of its own, on its card. */
  change: (change: StationChange) => string;
  /** A station a reach gets to: by its name leading, and how long it takes there. */
  reached: (name: string, minutes: number) => string;
};

/**
 * How the map is set: everything the app decides and the map shows, as one object (`ARCHITECTURE.md`,
 * Props). The app owns it and gives it whole or in part to `update`, as often as it likes; the map
 * acts on what changed and never changes it itself.
 */
export type MapProps = {
  /**
   * The network drawn, its history and every fact about it: one instance, shared with the app. Another
   * (the network with a plan, or without) is drawn on the same map, where `arrival` says, the camera left where it is.
   */
  facts: NetworkFacts;
  /** The words it draws, the app's (`MapText`): a new one says every label, status, pill and card again. */
  text: MapText;
  /**
   * Where the map stands on a network as it is given it, read then and at no other time, so the two are
   * said together, before the map is ready as after: a moment (`Playheads.moment`), which means the same
   * on any network, where a cursor means something only to its own; `null` for where the network rests
   * (today, or a plan built). Moving through time after that is a command's.
   */
  arrival: Moment | null;
  theme: Theme;
  /** Flat from above, or tilted in 3D, the buildings standing; playback then follows from close by. */
  viewMode: ViewMode;
  /** Whether the stations are named, or only their dots shown. */
  stationLabels: boolean;
  /** Whether the basemap names its streets and places, or shows the city unnamed but for the stations. */
  streetLabels: boolean;
  /** Whether planned track is drawn bold, still broken but wider and stronger: for a map that is about the plan. */
  boldPlans: boolean;
  /** Whether trains run on the lines: an illustration, the network keeping no timetable. */
  trains: boolean;
  /** The lines brought forward, the rest faded, as for a line's panel; `null` for every line alike. A line drawn as another at the moment is that line, as in every answer. A route or a reach fades them all. */
  focusedLines: LineId[] | null;
  /** The station ringed, flown to when it changes; `null` for none. */
  selectedStation: StationId | null;
  /** What is drawn over the network, worked out again on each date and theme; `null` for nothing. */
  overlay: OverlayRequest | null;
  /** The playback speed: 1 is normal. */
  speed: number;
  /** How the camera follows playback. */
  camera: CameraMode;
  /**
   * In 3D, following playback, whether the camera turns slowly round what it looks at while playback
   * plays and nothing else moves it (a change held, or none playing), so the picture never stands still.
   */
  drift: boolean;
  /** Room the app's own panels take up, kept clear when the camera frames something. */
  padding: Padding;
  /** Panels the app lays over the map's edges, pixels: the map's centre and every frame stay clear of them, what is drawn stays put. */
  cover: Padding;
  /** The city's outline, which coverage is measured within; `null` for none (yet). */
  boundary: CityBoundary | null;
};

/**
 * How a play is seen, for how long it lasts (`playSecondsOf`): as the map's props would have it, in a
 * frame of a size, from where its camera stands as it opens.
 */
export type PlaySeen = Pick<MapProps, 'viewMode' | 'camera' | 'drift' | 'padding'> & {
  /** The map's size, pixels. */
  size: { width: number; height: number };
  /**
   * Where the camera stands as the play opens: lying flat, as close as frames a box with room round it,
   * as `fitNetwork` frames a network's extent; `null` for no box, where the map itself opens.
   */
  opening: { bounds: Bounds | null; padding: Padding };
};

/** Makes a MapLibre map: MapLibre's own, or a test's stand-in. */
export type CreateMap = (options: MapOptions) => MapLibreMap;

/** Asks for the next frame, and cancels one asked for: `requestAnimationFrame` unless a test steps frames by hand. */
export type FrameScheduler = {
  request: (frame: (now: number) => void) => number;
  cancel: (id: number) => void;
};

/** A listener for each event, given when the map is made so nothing it says while starting is missed. */
export type TransitMapListeners = { [Name in keyof TransitMapEvents]?: (payload: TransitMapEvents[Name]) => void };

/**
 * Props given to `update`, whole or in part: one given as `undefined` is one not given, so an app may
 * pass on a value it may not have.
 */
export type MapPropsUpdate = { [Key in keyof MapProps]?: MapProps[Key] | undefined };

/** What a `TransitMap` is made with. */
export type TransitMapOptions = {
  container: HTMLElement;
  /** How it is set at first: the network it draws and its words, and the rest as given or the defaults (`DEFAULT_MAP_PROPS`). */
  props: Pick<MapProps, 'facts' | 'text'> & MapPropsUpdate;
  /** Its listeners, from the start. */
  on?: TransitMapListeners;
  /** Where the map opens. Without one it fits the whole network. */
  view?: MapView;
  /** Where to draw the overview inset. Without one there is no minimap. */
  minimapContainer?: HTMLElement;
  /**
   * Where MapLibre's worker script is served. A bundler that moves MapLibre (Vite does) breaks the
   * path it works out itself, so the app passes the URL its bundler gives the file.
   */
  workerUrl?: string;
  /** Whether MapLibre draws its credits on the map (the default). Without them the app must show `credits` itself, as the licences ask. */
  attributionControl?: boolean;
  /** Makes the MapLibre maps, the main one and the minimap's: MapLibre's own unless a test gives a stand-in. */
  createMap?: CreateMap;
  /** Asks for frames: `requestAnimationFrame` unless a test steps them by hand. */
  scheduler?: FrameScheduler;
};

/** One credit the map owes: the basemap's or the data's. */
export type Credit = { text: string; url?: string };

/**
 * Where playback is: its playhead (the changes done, the clock, how far the next change has been
 * drawn), which `seek` takes back as it is, and what stands round it, as `NetworkFacts.playheads` says.
 */
export type TimeState = Playhead & {
  /** The playhead is today's. */
  atToday: boolean;
  /** The playhead is where the map rests: today, or for a network with a plan the plan built. */
  atRest: boolean;
  /** The map shows a plan: a planned change done, or one being drawn. `time` is then the end of the dates. */
  inPlan: boolean;
  playing: boolean;
  /** The network's size on the map, as the facts count it there (`FactsAt.stats`): the change being drawn as far as it is drawn, so a count moves as soon as its line does. */
  stats: NetworkStats;
};

/**
 * What the map draws over the network, worked out again on each date and theme: one of the ways between
 * two stations (`option`, fastest first: `FactsAt.routes`), how far one gets from a station, or how much
 * of the city is within a distance of one; with `gain`, how much was as the network's plan is laid on
 * it (`Playheads.laid`), and what the plan gains on it by the date shown, spreading over it from the
 * stations that bring it as it comes in.
 */
export type OverlayRequest =
  | { kind: 'route'; from: StationId; to: StationId; option: number }
  | { kind: 'reach'; from: StationId }
  | { kind: 'coverage'; metres: CoverageDistance; gain?: boolean };

/**
 * What the overlay drawn came to on the date shown, for the app to list: a route's every way and the
 * one drawn (the option asked for, or the last there is on the date: `null` for none); `null` for a
 * reach or coverage there is none of on the date.
 */
export type OverlayResult =
  | { kind: 'route'; routes: RouteInfo[]; shown: number | null }
  | { kind: 'reach'; reach: ReachInfo | null }
  | { kind: 'coverage'; coverage: CoverageInfo | null };

/** Events a `TransitMap` emits, by name. */
export type TransitMapEvents = {
  /** The map is ready: its style loaded, its layers drawn as its props say. */
  status: 'ready';
  /** The playhead, playing state or stats changed. */
  time: TimeState;
  /**
   * The change whose step plays at the play's time (`ChangeInfo`), told as it starts or a jump lands in
   * it; `null` once none does: between dates, where a step starts or ends, and once all has played.
   */
  step: ChangeInfo | null;
  /** How many of the current step's stations have appeared. */
  stepProgress: number;
  /** A station was clicked (its id), or the map away from any (`null`). */
  stationClick: StationId | null;
  /** The selected station is not on the map at the moment shown: its ring is hidden while it is away. Its id: advice; the prop stays the app's. */
  selectionGone: StationId;
  /** The overlay drawn was worked out again, for a new request, date or theme; `null` once it is cleared. */
  overlay: OverlayResult | null;
  /** Playback reached today. */
  end: undefined;
  /** The map stopped moving, by the user's hand or the camera's: where it looks now. */
  view: MapView;
};
