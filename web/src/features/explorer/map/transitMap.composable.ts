import { MapUnavailableError, TransitMap } from '@raillineage/map/transitMap.service';
import { required } from '@raillineage/utils/required.utils';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { useExplorerStore } from '~/features/explorer/explorer.store';
import { useMapStore } from '~/features/explorer/map/map.store';
import { useTimeStore } from '~/features/explorer/time/time.store';
import { useToolsStore } from '~/features/explorer/tools.store';
import type { TransitMapMount } from '~/utils/transitMap.types';

/**
 * Makes the map and takes it down: an effect, and nothing else. On mount it makes the map with the
 * explorer's `mapProps`, where the map store says it looks, and listeners that call the stores'
 * actions with what it says; it hands the map to the map store (`ATTACH`), or tells it the browser
 * cannot draw one (`MARK_UNAVAILABLE`), gives it each change of `mapProps`, the time the clock stands at
 * among them, and takes it down on unmount. Each frame gives the time store the page's clock
 * (`performance.now`, which a recorder moves itself), its own clock moving on by it (`FRAME`). Commands
 * reach the map through the stores' actions only. Client only: call it inside `<ClientOnly>`.
 *
 * @param mount - Where the map and the minimap go.
 */
export const useTransitMap = (mount: TransitMapMount): void => {
  const explorer = useExplorerStore();
  const mapStore = useMapStore();
  const timeStore = useTimeStore();
  const tools = useToolsStore();
  let map: TransitMap | null = null;
  let frame = 0;

  /** Each frame: the page's clock to the time store. */
  const tick = () => {
    timeStore.FRAME(performance.now());
    frame = requestAnimationFrame(tick);
  };

  onMounted(() => {
    const props = explorer.mapProps;
    if (!props) return;
    try {
      map = new TransitMap({
        // `onMounted`: its element is in the page.
        container: required(mount.container.value ?? undefined, "the map's element"),
        minimapContainer: mount.minimapContainer.value ?? undefined,
        props,
        ...(mapStore.view && { view: mapStore.view }),
        // The page shows the credits itself, in a corner of the map.
        attributionControl: false,
        workerUrl,
        on: {
          overlay: result => tools.SET_OVERLAY_RESULT(result),
          view: view => mapStore.SET_VIEW(view),
          stationClick: id => explorer.CLICK_STATION(id),
          // The station open left the map on another date: its view closes.
          selectionGone: () => explorer.CLOSE_STATION(),
        },
      });
    } catch (error) {
      if (!(error instanceof MapUnavailableError)) throw error;
      mapStore.MARK_UNAVAILABLE();
      return;
    }
    mapStore.ATTACH(map);
    frame = requestAnimationFrame(tick);
  });

  // Another network is one of them, with the time to stand at on it: drawn on the same map.
  watch(
    () => explorer.mapProps,
    props => props && map?.update(props),
  );

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    mapStore.DETACH();
    map?.destroy();
    map = null;
  });
};
