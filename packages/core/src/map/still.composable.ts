import { BasemapStill } from '@raillineage/map/basemapStill.service';
import { WORKER_URL } from '@raillineage/map/worker.constants';
import { required } from '@raillineage/utils/required.utils';
import { onBeforeUnmount, onMounted, type ShallowRef } from 'vue';
import type { BasemapStillBinding } from './map.types';

/**
 * Makes an app's still of the basemap and takes it down: an effect, and nothing else, as `useTransitMap` is for the
 * map that plays. On mount, its element laid out at the picture's size, the app opens what it shows (`open`), and the
 * still is made with it, its MapLibre worker the map's own, framed at once, and handed to the app (`attach`); on
 * unmount it lets the app know (`detach`) and takes it down. It holds nothing: every value is the app's. Client only.
 *
 * @param container - Where the still goes.
 * @param binding - What the still shows, and the app's actions for it.
 */
export const useBasemapStill = (container: Readonly<ShallowRef<HTMLElement | null>>, binding: BasemapStillBinding): void => {
  let still: BasemapStill | null = null;

  onMounted(() => {
    // `onMounted`: its element is in the page, laid out.
    const element = required(container.value ?? undefined, "the still's element");
    binding.open();
    const shown = binding.shown();
    if (!shown) return;
    still = new BasemapStill({ ...shown, container: element, workerUrl: WORKER_URL });
    binding.attach(still);
  });

  onBeforeUnmount(() => {
    if (!still) return;
    binding.detach();
    still.destroy();
    still = null;
  });
};
