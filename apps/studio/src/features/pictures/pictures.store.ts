import type { BasemapStill } from '@raillineage/map/basemapStill.service';
import type { StillShown } from '@raillineage/map/basemapStill.types';
import type { City } from '@raillineage/parser/city.types';
import type { CityPicture } from '@raillineage/parser/files.types';
import { defineStore } from 'pinia';
import { computed, markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';
import { pictureOf } from '~/features/pictures/pictures.utils';
import type { PageState } from '~/node/chrome/page.types';

/**
 * One of a city's pictures, as its command draws it (`pnpm data:pictures`): what its still shows (`pictureOf`), and
 * the still while it is mounted, which says when it is drawn. The view makes the still with core's
 * `useBasemapStill`, which reads `shown`, and calls these actions with it.
 */
export const usePictureStore = defineStore(STORE_IDS.PICTURE, () => {
  // ---- State
  /** Whether it is opened on a network: until then, nothing is known of what it shows. */
  const opened = ref(false);
  /** What the still shows, once opened; `null` for nothing to draw, a network with no track. */
  const shown = shallowRef<StillShown | null>(null);
  /** The still, while mounted. */
  const still = shallowRef<BasemapStill | null>(null);

  // ---- Getters
  /** Opened on a network with no track: nothing to draw, which its page says, never ready. */
  const nothingToDraw = computed(() => opened.value && shown.value === null);
  /** Where the picture is, as its page tells the Chrome that draws it: a still, it plays nothing, ready once its still is made. */
  const pageState = computed((): PageState => (still.value ? 'ready' : 'loading'));

  // ---- Actions
  /**
   * Opens the picture on a city's network, its still not yet made.
   *
   * @param network - The city's network.
   * @param picture - Which of its pictures.
   */
  const OPEN = (network: City, picture: CityPicture) => {
    opened.value = true;
    shown.value = pictureOf(network, picture);
    still.value = null;
  };
  /**
   * Takes the still, once it is made.
   *
   * @param made - The still.
   */
  const ATTACH = (made: BasemapStill) => {
    still.value = markRaw(made);
  };
  /** Lets the still go, as it is taken down. */
  const DETACH = () => {
    still.value = null;
  };

  return {
    // State
    opened,
    shown,
    still,
    // Getters
    nothingToDraw,
    pageState,
    // Actions
    OPEN,
    ATTACH,
    DETACH,
  };
});
