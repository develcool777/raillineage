import { NO_COVER } from './planning/camera.constants';
import type { MapProps, Padding } from './transitMap.types';

/** Room kept clear around the map's edges when no padding is given. */
const DEFAULT_PADDING: Padding = { top: 140, bottom: 120, left: 60, right: 60 };

/**
 * How a map is set unless told otherwise: dark, flat, named, every line alike, nothing selected or
 * drawn over it. Its order is the order the props are drawn in once the map is ready: the room the
 * camera keeps first, then how it looks, then what it frames (the station selected, the overlay), so
 * no later prop cancels the camera's move to it.
 */
export const DEFAULT_MAP_PROPS: Omit<MapProps, 'facts' | 'text' | 'time'> = {
  padding: DEFAULT_PADDING,
  cover: NO_COVER,
  theme: 'dark',
  viewMode: '2d',
  stationLabels: true,
  streetLabels: true,
  basemap: 'full',
  boldPlans: false,
  trains: false,
  focusedLines: null,
  speed: 1,
  camera: 'follow',
  drift: false,
  boundary: null,
  selectedStation: null,
  overlay: null,
  film: null,
};

/** Labels of a step's new stations fade over the last part of its hold. */
export const NEW_LABEL_FADE_FRACTION = 0.3;

/** Zoom when flying to a selected station, at least. */
export const SELECTED_STATION_ZOOM = 13;

/** How long the camera takes to fly to a selected station, ms. */
export const SELECT_FLY_MS = 800;

/** Room the camera keeps beside a route it frames, pixels: its stops' names are written to their right. */
export const ROUTE_NAME_ROOM = { right: 110, top: 12, bottom: 12 };

/** How long the camera takes to fit the whole network, ms. */
export const FIT_NETWORK_MS = 1200;
