import type { Theme } from '@raillineage/engine/facts.types';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import type { CreateMap } from '../transitMap.types';

/** A line's track drawn over a still, in one theme's colour: dashed for track not built. */
export type StillTrack = { color: string; paths: LngLat[][]; dashed?: boolean };

/**
 * What a still shows, given once: the basemap in a theme's colours, framed round a box as the map frames a network
 * (`cameraForBounds`), and any track drawn over it, bottom first.
 */
export type StillShown = {
  theme: Theme;
  /** The box to frame: a network's, as its facts frame it (a sketch's `extent`). */
  bounds: Bounds;
  /** Room kept round it, CSS pixels. */
  padding: number;
  /** The deepest it zooms, for a box that small. */
  maxZoom: number;
  track: StillTrack[];
};

/** What a `BasemapStill` is made with: what it shows, and where. */
export type BasemapStillOptions = StillShown & {
  /** The element it is drawn in, laid out at the picture's size. */
  container: HTMLElement;
  /** Where MapLibre's worker script is served, as for `TransitMap`. */
  workerUrl?: string;
  /** Makes its map: MapLibre's own unless a test gives a stand-in. */
  createMap?: CreateMap;
};
