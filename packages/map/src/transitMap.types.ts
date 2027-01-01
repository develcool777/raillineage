import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type {
  CoverageDistance,
  CoverageInfo,
  Names,
  Playhead,
  ReachInfo,
  RouteInfo,
  StationChange,
  StationStatus,
  Theme,
} from '@raillineage/engine/facts.types';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { Map as MapLibreMap, MapOptions } from 'maplibre-gl';
import type { Film } from './planning/film.service';
import type { Schedule } from './planning/schedule.service';

/** `follow` goes to each change and frames it, as close as it fits; `overview` the change plus the network so far; `free` leaves the camera alone. */
export type CameraMode = 'follow' | 'overview' | 'free';

/** How the map is seen: flat from above, or tilted in 3D, the city's buildings standing as the camera comes down. */
export type ViewMode = '2d' | '3d';

/** How much of the city the basemap shows under the network: all of it, or its land and water alone. */
export type BasemapDetail = 'full' | 'bare';

/** Room around the map's edges that the camera keeps clear, in pixels. */
export type Padding = { top: number; bottom: number; left: number; right: number };

/** Where the map looks. */
export type MapView = { center: LngLat; zoom: number };

/**
 * Where the map's play stands, as the app's clock has it (`MapProps.time`): a playhead of the network
 * given with it, exactly, where the app goes in the history (a page opening, another network, a seek),
 * the camera left where it is until a change takes it; or seconds at 1× into the play's schedule
 * (`TransitMap.schedule`), as the app's clock plays it, the camera where its plan has it then.
 */
export type PlayTime = Playhead | number;

/**
 * A play's schedule, as the app's clock reads it (`TransitMap.schedule`): how long it lasts, where a time
 * is on it and what is there, the same play seen another way, and the moves on through it, which plan
 * each change's camera as the play gets to its start, so a time played to is where the map draws it.
 */
export type PlaySchedule = Pick<Schedule, 'view' | 'length' | 'timeOf' | 'pointAt' | 'playheadAt' | 'timeAt' | 'seen' | 'reach' | 'skipFrom'>;

/** A film at a time, as the map draws it (`MapProps.film`): the film, and seconds into it. */
export type FilmTime = { film: Film; seconds: number };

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
   * (the network with a plan, or without) is drawn on the same map, at the `time` given with it, the
   * camera left where it is.
   */
  facts: NetworkFacts;
  /** The words it draws, the app's (`MapText`): a new one says every label, status, pill and card again. */
  text: MapText;
  /**
   * Where its play stands (`PlayTime`), the app's clock's, the map's own never: what it draws is the
   * schedule's at that time, however the clock got there. A playhead is the `facts`' given with it; seconds
   * are into the schedule as the props see it (`TransitMap.schedule`): seen another way, the app gives
   * where the same place is on that one (`Schedule.timeAt`) with the view.
   */
  time: PlayTime;
  theme: Theme;
  /** Flat from above, or tilted in 3D, the buildings standing; playback then follows from close by. */
  viewMode: ViewMode;
  /** Whether the stations are named, or only their dots shown. */
  stationLabels: boolean;
  /** Whether the basemap names its streets and places, or shows the city unnamed but for the stations. */
  streetLabels: boolean;
  /**
   * How much of the city the basemap shows: all of it (`full`), or its land and water alone (`bare`), none
   * of its streets, rails, buildings, borders, airports or names, whatever `streetLabels` says: a picture
   * of the network, its lines all that stands out.
   */
  basemap: BasemapDetail;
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
  /** How fast the app's clock plays the map, 1 at 1×: the camera's moves take real time, so a change waits for one as long as it takes at that speed. */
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
  /**
   * A video's frame: its film at a time, given with the props the film has there (`Film.propsAt`), its
   * network, its time and how it is seen among them. The camera is the film's, set where it has it, as are
   * the buildings, as far as they stand, and coverage, as far as it has come in, so the frame drawn is the
   * film's at that time, however the app got there; its plays stand on its schedules. `null` for none: the
   * map's camera its own, as the explorer's is.
   */
  film: FilmTime | null;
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
  /** How it is set at first: the network it draws, its words and where its play stands, and the rest as given or the defaults (`DEFAULT_MAP_PROPS`). */
  props: Pick<MapProps, 'facts' | 'text' | 'time'> & MapPropsUpdate;
  /** Its listeners, from the start. */
  on?: TransitMapListeners;
  /** Where the map opens. Without one it fits the whole network. */
  view?: MapView;
  /** Where to draw the overview inset. Without one there is no minimap. */
  minimapContainer?: HTMLElement;
  /**
   * Where MapLibre's worker script is served. A bundler that moves MapLibre (Vite does) breaks the
   * path it works out itself, so it is given the URL its bundler serves the file at: in a Vite app the
   * map's own (`WORKER_URL`, which core's map composable passes).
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
  /** A station was clicked (its id), or the map away from any (`null`). */
  stationClick: StationId | null;
  /** The selected station is not on the map at the moment shown: its ring is hidden while it is away. Its id: advice; the prop stays the app's. */
  selectionGone: StationId;
  /** The overlay drawn was worked out again, for a new request, date or theme; `null` once it is cleared. */
  overlay: OverlayResult | null;
  /** The map stopped moving, by the user's hand or the camera's: where it looks now. */
  view: MapView;
};
