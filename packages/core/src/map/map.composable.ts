import { MapUnavailableError, TransitMap } from '@raillineage/map/transitMap.service';
import { WORKER_URL } from '@raillineage/map/worker.constants';
import { required } from '@raillineage/utils/required.utils';
import { onBeforeUnmount, onMounted, watch } from 'vue';
import type { TransitMapBinding, TransitMapMount } from './map.types';

/**
 * Makes an app's map and takes it down: an effect, and nothing else, the one both apps mount the map
 * with. On mount, its element laid out, the app opens what it shows at its size (`open`); then the map
 * is made with the app's props, where it says the map looks, and its listeners, its MapLibre worker the
 * map's own, and its credits left to the app to show (`MapCredits`), and handed to the app (`attach`).
 * A browser that cannot draw one is said to the app (`unavailable`). It gives the map each change of the
 * props, and an app that plays its map each frame the page's clock (`frame`), which moves the app's clock
 * on and with it the map's time; on unmount it lets the app know (`detach`) and takes the map down. It
 * holds nothing: every value is the app's. Client only.
 *
 * @param mount - Where the map and the minimap go.
 * @param binding - What the map shows, and the app's actions for what it says.
 */
export const useTransitMap = (mount: TransitMapMount, binding: TransitMapBinding): void => {
  let map: TransitMap | null = null;
  let frame = 0;

  /** Each frame: the page's clock to the app that plays its map. */
  const tick = () => {
    binding.frame?.(performance.now());
    frame = requestAnimationFrame(tick);
  };

  onMounted(() => {
    // `onMounted`: its element is in the page, laid out.
    const container = required(mount.container.value ?? undefined, "the map's element");
    binding.open?.({ width: container.clientWidth, height: container.clientHeight });
    const props = binding.props();
    if (!props) return;
    const view = binding.view?.();
    try {
      map = new TransitMap({
        container,
        props,
        ...(view && { view }),
        ...(mount.minimapContainer?.value && { minimapContainer: mount.minimapContainer.value }),
        ...(binding.on && { on: binding.on }),
        // The app shows the credits itself, where its page has room for them.
        attributionControl: false,
        workerUrl: WORKER_URL,
      });
    } catch (error) {
      if (!(error instanceof MapUnavailableError) || !binding.unavailable) throw error;
      binding.unavailable();
      return;
    }
    binding.attach(map);
    // A still asks for no frame: its map stands at the one time it is given.
    if (binding.frame) frame = requestAnimationFrame(tick);
  });

  // What the map shows changed: it is given it, and what it has already does nothing.
  watch(binding.props, props => props && map?.update(props));

  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    if (!map) return;
    binding.detach();
    map.destroy();
    map = null;
  });
};
