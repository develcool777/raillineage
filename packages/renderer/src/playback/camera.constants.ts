/** Closest zoom when framing the network around a change. */
export const OVERVIEW_MAX_ZOOM = 12.5;

/** The camera stays where it is when it frames a change (`follow`), or has what it touches in view (`overview`), and its zoom is within this of the framing's. */
export const ZOOM_SLACK = 1;

/** A point this far past an edge of the view still counts as in it, and a centre this far from a framing's as at it, pixels: a fit lands give or take a rounding. */
export const EDGE_SLACK_PX = 1;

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

/**
 * Street level, where the buildings stand: the closest the camera comes to a change it follows, on the
 * flat map and in 3D, framing it as close as it fits; in 3D, how close it rides along a line, one zoom
 * for every stretch, long or short, so the streets pass at the line's pace alike. A station's close-up
 * (`closeUp`) comes down to it too.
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
 * In 3D, the zoom the camera's flight rises to on its way, at least: high enough that the city below is
 * its streets' pattern, its buildings too small to pass as blocks of their own, so the flight reads calm
 * and a video's 1080p copy keeps it sharp.
 */
export const CHASE_FLIGHT_PEAK_ZOOM = 12;

/**
 * In 3D, how fast the camera turns round what it looks at while nothing else moves it (`drift`),
 * degrees a real second: enough that the picture never stands still, little enough to be felt more
 * than seen.
 */
export const DRIFT_DEGREES_PER_SECOND = 2.5;

/** How quickly the camera's drift comes up to its speed from still, per second: it eases in, never starting with a jolt. */
export const DRIFT_EASE_RATE = 0.8;

/** Following a line in 3D, how quickly the camera turns to face the way the tip moves. */
export const TURN_RATE = 1.5;

/** Following a line in 3D, the least the tip must move, km, before the camera turns with it: a still tip gives no direction. */
export const MIN_TURN_KM = 0.005;
