import type { TransitMap } from '@raillineage/map/transitMap.service';
import type { Credit, MapView } from '@raillineage/map/transitMap.types';
import { defineStore } from 'pinia';
import { markRaw, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';

/**
 * The map, once mounted (core's `useTransitMap` makes it, and the explorer's view hands it here), or
 * that the browser cannot draw one: what it owes credit to, where it looks, and the commands that move
 * its camera. No command moves it through time: the time store's clock gives it its time, through its
 * props. It reads no other store.
 */
export const useMapStore = defineStore(STORE_IDS.EXPLORER_MAP, () => {
  // ---- State
  /** The map, while mounted. */
  const map = shallowRef<TransitMap | null>(null);
  /** What the map owes credit to, once mounted. */
  const credits = shallowRef<Credit[]>([]);
  /** Where the map looks: as it opened, then as it tells it. */
  const view = shallowRef<MapView | null>(null);
  /** The browser cannot draw the map (no WebGL2): the page says so where it would be. */
  const unavailable = shallowRef(false);

  // ---- Actions
  /**
   * Opens on where the address says the map looks, if it says.
   *
   * @param opening - Where it looks, or `null` to fit the network.
   */
  const OPEN = (opening: MapView | null) => {
    view.value = opening;
  };
  /**
   * Takes the map, once mounted.
   *
   * @param mounted - The map.
   */
  const ATTACH = (mounted: TransitMap) => {
    map.value = markRaw(mounted);
    credits.value = mounted.credits;
    unavailable.value = false;
  };
  /** The browser could not draw the map: there is none to take. */
  const MARK_UNAVAILABLE = () => {
    unavailable.value = true;
  };
  /** Lets the map go, as it is taken down. */
  const DETACH = () => {
    map.value = null;
  };
  /**
   * The map stopped moving: where it looks now.
   *
   * @param next - Where it looks.
   */
  const SET_VIEW = (next: MapView) => {
    view.value = next;
  };
  /** Zooms in a step. */
  const ZOOM_IN = () => {
    map.value?.zoomIn();
  };
  /** Zooms out a step. */
  const ZOOM_OUT = () => {
    map.value?.zoomOut();
  };
  /**
   * Frames the whole network.
   *
   * @param durationMs - How long the move takes; the map's own time for it unless told.
   */
  const FIT_NETWORK = (durationMs?: number) => {
    map.value?.fitNetwork(durationMs);
  };

  return {
    // State
    map,
    credits,
    view,
    unavailable,
    // Actions
    OPEN,
    ATTACH,
    MARK_UNAVAILABLE,
    DETACH,
    SET_VIEW,
    ZOOM_IN,
    ZOOM_OUT,
    FIT_NETWORK,
  };
});
