/** Overlay sources and layers start with this; everything else on the map is basemap. */
export const OVERLAY_PREFIX = 'rt-';

/** The overlay's GeoJSON sources. */
export const SOURCES = {
  coverageHeat: 'rt-coverage-heat',
  coverageOutline: 'rt-coverage-outline',
  lines: 'rt-lines',
  gone: 'rt-gone',
  goneStations: 'rt-gone-stations',
  paused: 'rt-paused',
  interchangePauses: 'rt-interchange-pauses',
  pills: 'rt-pills',
  planned: 'rt-planned',
  transfers: 'rt-transfers',
  active: 'rt-active',
  growing: 'rt-growing',
  activeTransfers: 'rt-active-transfers',
  route: 'rt-route',
  routeStops: 'rt-route-stops',
  reachTrack: 'rt-reach-track',
  reachStops: 'rt-reach-stops',
  stations: 'rt-stations',
  goneLabels: 'rt-gone-labels',
  pulses: 'rt-pulses',
  selection: 'rt-selection',
} as const;

/** The overlay's layers, bottom to top. */
export const LAYERS = {
  coverageHeat: 'rt-coverage-heat',
  coverageOutline: 'rt-coverage-outline',
  buildings: 'rt-buildings',
  gone: 'rt-gone',
  goneStations: 'rt-gone-stations',
  paused: 'rt-paused',
  glow: 'rt-glow',
  lines: 'rt-lines',
  planned: 'rt-planned',
  transferCasing: 'rt-transfer-casing',
  transferCore: 'rt-transfer-core',
  interchangePauseBadges: 'rt-interchange-pause-badges',
  interchangePauseBars: 'rt-interchange-pause-bars',
  activeGlow: 'rt-active-glow',
  activeLines: 'rt-active-lines',
  activePlanned: 'rt-active-planned',
  growingGlow: 'rt-growing-glow',
  growingLines: 'rt-growing-lines',
  growingPlanned: 'rt-growing-planned',
  headGlow: 'rt-head-glow',
  headCore: 'rt-head-core',
  activeTransferCasing: 'rt-active-transfer-casing',
  activeTransferCore: 'rt-active-transfer-core',
  motion: 'rt-motion',
  pulses: 'rt-pulses',
  selection: 'rt-selection',
  stations: 'rt-stations',
  stationPauses: 'rt-station-pauses',
  goneLabels: 'rt-gone-labels',
  labels: 'rt-labels',
  newLabels: 'rt-new-labels',
  stationCards: 'rt-station-cards',
  pills: 'rt-pills',
  routeCasing: 'rt-route-casing',
  routeLine: 'rt-route-line',
  routeWalk: 'rt-route-walk',
  routeStops: 'rt-route-stops',
  routePassLabels: 'rt-route-pass-labels',
  routeLabels: 'rt-route-labels',
  reachTrack: 'rt-reach-track',
  reachStops: 'rt-reach-stops',
  reachLabels: 'rt-reach-labels',
  reachOriginLabel: 'rt-reach-origin-label',
} as const;

/** How strongly lines out of focus still show (`focusedLines`): a fraction of their usual opacity. */
export const UNFOCUSED_OPACITY = 0.15;

/** How strongly the stations still show behind a route: a fraction of their usual opacity. Their names go. */
export const BACKDROP_STATION_OPACITY = 0.25;

/** How strongly track gone for good shows, and its stations, in the theme's grey. */
export const GONE_OPACITY = 0.85;

/** How much of a hollow dot's fill is left: a planned station's, or one out of service for a spell. */
export const HOLLOW_FILL = 0.2;

/** How much of an out-of-service station's names goes: they stay to read, but quieter than those in service. */
export const OUT_OF_SERVICE_NAME_DIM = 0.45;

/** How strongly track closed for a spell shows: its line's colour, faded, where it stands, until its trains are back. */
export const PAUSED_OPACITY = 0.35;

/**
 * The marks of a spell, as MapLibre takes them (`pauseImages`): a line's badge beside a station, a disc
 * in its line's colour; the two bars (‖) on it, and on each of its stations out of service; their side
 * and pixels to a screen pixel. Drawn at 1 (`icon-size`), the badge is 16 pixels across, its bars 7 high.
 */
export const PAUSE_IMAGES = { badge: 'rt-pause-badge', bars: 'rt-pause-bars', size: 48, pixelRatio: 2 } as const;

/**
 * How far a line's pause badge beside a station stands from its middle, in the badge's own size
 * (`icon-offset`, which grows with it as the map zooms): clear of an interchange's ring.
 */
export const INTERCHANGE_PAUSE_OFFSET = 26;

/** Round ends and joins, so segments meet without seams. */
export const LINE_LAYOUT = { 'line-cap': 'round', 'line-join': 'round' } as const;

/** A plan's track, not built: dash and gap, in line widths, on the map and while its step plays. */
export const PLANNED_DASHES = [1.2, 1];

/** A plan's track drawn bold (`boldPlans`): longer dashes, a shorter gap, on wider line. */
export const BOLD_PLANNED_DASHES = [2.4, 0.8];

/**
 * The box a station's card stands on (`cardImage`): its id, its side and its corners' radius in
 * the image's pixels, and those to a screen pixel, so it is sharp on a video's.
 */
export const CARD_IMAGE = { id: 'rt-card', size: 64, radius: 12, pixelRatio: 2 } as const;

/** Ordinary station labels show from this zoom; new stations are labelled at any zoom. */
export const LABEL_MIN_ZOOM = 12;

/**
 * The sides of its dot a name tries in turn, where the map may leave it out for want of room (a
 * station's label, a reach's, a route's passed stop): right of it, then left, under and over it, so
 * one crowded on its right moves rather than goes; left out only where all four are taken. Each is
 * the side of the name nearest the dot, as MapLibre anchors it. A name always drawn sits right.
 */
export const NAME_SIDES: ('left' | 'right' | 'top' | 'bottom')[] = ['left', 'right', 'top', 'bottom'];

/**
 * The closest zoom the overlay's sources are cut into tiles at: closer, MapLibre stretches those
 * tiles, still within a metre. A source sent new data each frame (a line growing) is cut again for
 * every tile in view: at street level in 3D, a score of them at zoom 18, a few at 14.
 */
export const OVERLAY_SOURCE_MAX_ZOOM = 14;

/**
 * The closest zoom the growing piece of a line and its head are cut at: sent every frame, each send
 * re-cuts every tile of it in view, and a few metres moving need no finer than 0.6 m, under a pixel
 * at street level.
 */
export const GROWING_SOURCE_MAX_ZOOM = 13;

/**
 * How long a station new to the map takes to pop in, seconds at 1×: the play's time, so it plays at the
 * play's speed, as the line reaching it does, and is over before its step ends.
 */
export const POP_IN_SECONDS = 0.45;

/**
 * How long a station's ring takes to expand and fade, or to close in on one going, seconds at 1×: the
 * play's time, as a pop-in's, over before its step ends, however the step plays (`CHANGE_PLAYS`).
 */
export const PULSE_SECONDS = 1.1;

/** How much bigger a pulse ring gets than the dot it starts from. */
export const PULSE_GROWTH = 1.8;
