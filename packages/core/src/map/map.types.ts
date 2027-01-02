import type { BasemapStill } from '@raillineage/map/basemapStill.service';
import type { StillShown } from '@raillineage/map/basemapStill.types';
import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { MapView, TransitMapListeners, TransitMapOptions } from '@raillineage/map/transitMap.types';
import type { ShallowRef } from 'vue';

/** Where an app mounts its map. */
export type TransitMapMount = {
  /** Where the main map goes. */
  container: Readonly<ShallowRef<HTMLElement | null>>;
  /** Where the minimap goes; none for a map without one. */
  minimapContainer?: Readonly<ShallowRef<HTMLElement | null>>;
};

/**
 * What an app gives its map and does with what the map says, each its stores': the map draws, and the
 * app holds every value, so each of these reads a store or calls one of its actions.
 */
export type TransitMapBinding = {
  /**
   * What the map shows, its words with it (`MapProps.text`, the app's): read as the map is made, and given
   * it again on each change. No map is made while it is `null`.
   */
  props: () => TransitMapOptions['props'] | null;
  /** Where the map opens, read as it is made; without one, or `null`, it fits the whole network. */
  view?: () => MapView | null;
  /**
   * The map's element is laid out, before the map is made: an app that frames what it shows by its size
   * opens it at that size here, so the map is made with the props it gives.
   */
  open?: (size: { width: number; height: number }) => void;
  /** What the map says, from the start. */
  on?: TransitMapListeners;
  /** The map is made: the app keeps it, to send it its commands and ask it its schedule. */
  attach: (map: TransitMap) => void;
  /** The map is being taken down: the app lets it go. */
  detach: () => void;
  /**
   * Each frame, the page's clock, ms (`performance.now`, which a recorder moves itself), while the map is up;
   * none for an app whose map stands at one time, a still, which asks for no frame of its own.
   */
  frame?: (now: number) => void;
  /**
   * The browser cannot draw the map (no WebGL2): the app shows what it has in its place. An app that
   * has nothing to show without the map gives none, and the error stands.
   */
  unavailable?: () => void;
};

/** What an app gives its still of the basemap (`useBasemapStill`), and does with it, each its stores'. */
export type BasemapStillBinding = {
  /** The still's element is laid out, before the still is made: the app opens what it shows here. */
  open: () => void;
  /** What the still shows, read as it is made, once opened; none is made while it is `null`. */
  shown: () => StillShown | null;
  /** The still is made: the app keeps it, to ask whether it is drawn. */
  attach: (still: BasemapStill) => void;
  /** The still is being taken down: the app lets it go. */
  detach: () => void;
};
