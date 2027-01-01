import type { MapView, Padding } from '../transitMap.types';

/** No panel over a frame's edges. */
export const NO_COVER: Padding = { top: 0, bottom: 0, left: 0, right: 0 };

/** Where a map opens given nothing to frame: MapLibre's own opening, the whole world. */
export const WORLD_VIEW: MapView = { center: [0, 0], zoom: 0 };

/** Room kept clear at the map's sides when it first opens, pixels. */
export const OPENING_SIDE_PADDING = 40;

/** The closest the map opens on a whole network: a short line keeps some city around it. */
export const OPENING_MAX_ZOOM = 12.5;

/** How many pixels across a tile is in MapLibre's world: the whole world at zoom 0. */
export const MAP_TILE_PX = 512;

/** The closest the map goes, as MapLibre's does unless told: a fit of a box with no size stops there. */
export const MAX_MAP_ZOOM = 22;

/** The farthest out the map goes, as MapLibre's does unless told: a flight given no `minZoom` rises no higher. */
export const MIN_MAP_ZOOM = -2;

/** Closest zoom when framing the network around a change. */
export const OVERVIEW_MAX_ZOOM = 12.5;

/** The camera stays where it is when it frames a change (`follow`), or has what it touches in view (`overview`), and its zoom is within this of the framing's. */
export const ZOOM_SLACK = 1;

/** A point this far past an edge of the view still counts as in it, and a centre this far from a framing's as at it, pixels: a fit lands give or take a rounding. */
export const EDGE_SLACK_PX = 1;

/** Seconds at 1× before each change when the camera does not move to it (free, or there already): just a beat. */
export const FREE_CAMERA_PRE_SECONDS = 0.15;

/** Shortest a camera move takes, ms, whatever the speed: quicker is a jolt. */
export const MIN_MOVE_MS = 700;

/** In 3D, how far the camera tilts, degrees: low enough to see the buildings stand, high enough to see the streets. */
export const VIEW_3D_PITCH = 60;

/** In 3D, the camera's turn when it is seen in 3D but nothing turns it, degrees: the buildings a little from the side. */
export const VIEW_3D_BEARING = -20;

/** Turning the map to 3D, the camera comes down to at least this zoom: where the buildings stand. */
export const VIEW_3D_ENTRY_ZOOM = 15;

/** How long the camera takes to tilt into 3D or back to the flat map, ms. */
export const VIEW_TILT_MS = 1200;

/** How long a step in or out takes (`zoomIn`, `zoomOut`), ms: as MapLibre's own buttons take it. */
export const ZOOM_STEP_MS = 500;

/**
 * Street level, where the buildings stand: the closest the camera comes to a change it follows, on the
 * flat map and in 3D, framing it as close as it fits; in 3D, how close it rides along a line, one zoom
 * for every stretch, long or short, so the streets pass at the line's pace alike. A film's close-up on a
 * station (`ShotMove`'s `closesUp`) comes down to it too.
 */
export const CLOSE_UP_ZOOM = 15.5;

/**
 * In 3D, how long the camera's flight to where a change starts takes for each km it crosses, ms at 1×:
 * it rises as it goes and comes down there, so it never crosses the city at street level, drawing every
 * street on the way, nor cuts there; a short way, or a fast playback's, takes a calm move (`MIN_MOVE_MS`).
 * Slow enough that the city below changes scale gently: a video's copy at 1080p, its bits spread thin,
 * keeps its buildings through a gentle flight and smears them in a quick one.
 */
export const CHASE_FLIGHT_MS_PER_KM = 400;

/** In 3D, the longest the camera's flight to where a change starts takes, ms at 1×, however far it is. */
export const CHASE_FLIGHT_MAX_MS = 4000;

/**
 * In 3D, the farthest out the camera's flight to where a change starts rises, as a zoom (MapLibre's
 * `minZoom`): a long flight rises to it and no higher, the city below its streets' pattern, never a map
 * of the region, so the flight reads calm and a video's 1080p copy keeps it sharp; a short one rises
 * only as its own arc does.
 */
export const CHASE_FLIGHT_PEAK_ZOOM = 12;

/**
 * How much a flight rises as it goes far, as MapLibre's own (`curve`, van Wijk and Nuij's ρ): about the
 * height that makes the move seem quickest to the eye.
 */
export const FLIGHT_CURVE = 1.42;

/** A flight's way, or its change of span, shorter than this, pixels, is none: it only zooms, or only turns (MapLibre's own). */
export const STILL_FLIGHT_PX = 0.000002;

/**
 * How much faster than its zoom an ease's centre moves as it sets off, at most, zooming in; zooming out,
 * as much slower (MapLibre's own): what it moves to comes into view as it closes in.
 */
export const EASE_MOST_SPEEDUP = 2;

/** How every move of the camera eases in and out: MapLibre's own easing, a cubic Bézier's control points. */
export const MOVE_EASING = { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 } as const;

/** How many times a share of a move's time is halved to find it on the easing's curve: to a billionth, finer than any frame shows. */
export const MOVE_EASING_HALVINGS = 30;

/**
 * In 3D, how fast the camera turns round what it looks at while nothing else moves it (its drift),
 * degrees a real second: enough that the picture never stands still, little enough to be felt more
 * than seen.
 */
export const DRIFT_DEGREES_PER_SECOND = 2.5;

/** How quickly the camera's drift comes up to its speed from still, per real second: it eases in, never starting with a jolt. */
export const DRIFT_EASE_RATE = 0.8;

/** Following a line in 3D, how quickly the camera turns to face the way the tip moves, per real second. */
export const TURN_RATE = 1.5;

/** Following a line in 3D, the least the tip must move, km, before the camera turns with it: a still tip gives no direction. */
export const MIN_TURN_KM = 0.005;

/** Following a line in 3D, how often the camera's turn is worked out as it rides, seconds at 1×: between two, it turns evenly. */
export const RIDE_STEP_SECONDS = 1 / 30;

/**
 * Following a growing line, the camera sits on its middle over this far either side of the front,
 * km: a sharp bend is rounded, never turned on the spot.
 */
export const CHASE_SMOOTHING_KM = 0.12;

/**
 * Following a growing line, the camera keeps the front's pace over this long either side of the
 * moment, seconds at 1×: the front stops at each station as a train does, and the camera glides
 * past it, at the pace the front keeps on the whole, never stopping and starting with it.
 */
export const CHASE_STEADY_SECONDS = 1.2;

/** How many moments the camera's steady pace is taken over (`CHASE_STEADY_SECONDS`): enough that it never steps. */
export const CHASE_STEADY_SAMPLES = 13;

/** Following a growing line, the camera faces from this far behind the front, km. */
export const CHASE_BEHIND_KM = 0.15;

/** Following a growing line, the camera faces to this far ahead of the front, km: it turns before a bend, not in it. */
export const CHASE_AHEAD_KM = 0.35;

/**
 * Room the camera keeps beside the stations a change is about, pixels: each one's card is written to
 * its right, centred on it, as wide as a name on one line at its widest (`text-max-width`), and as tall as a renamed station's
 * card, its old names over its new.
 */
export const STATION_CARD_ROOM: Partial<Padding> = { right: 440, top: 90, bottom: 90 };
