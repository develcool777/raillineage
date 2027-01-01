import type { City } from '@raillineage/parser/city.types';
import { fetchCity, servedAddressOf } from '@raillineage/parser/served.utils';
import { defineStore } from 'pinia';
import { markRaw, ref, shallowRef } from 'vue';
import { STORE_IDS } from '~/constants/store.constants';

/**
 * The city the video's pages show, its network fetched in the browser, where the map that draws it runs, as
 * the parser reads it (`fetchCity`), from where the studio serves the data (its base URL joined here: the
 * browser would read a path without it from the page's own address, `/<city>/data/…`). What the setup page
 * asks its plans of, and the video plays. An answer for a city no longer asked for is dropped.
 */
export const useNetworkStore = defineStore(STORE_IDS.VIDEO_NETWORK, () => {
  // ---- State
  /** The city asked for, by its id; `null` before any. */
  const city = ref<string | null>(null);
  /** Its network, once fetched. */
  const network = shallowRef<City | null>(null);
  /** Why it could not be fetched; `null` while it comes, and once it has. */
  const error = ref<string | null>(null);

  // ---- Actions
  /**
   * Fetches a city's network, the one before let go at once.
   *
   * @param asked - The city, by its id.
   */
  const LOAD = async (asked: string) => {
    city.value = asked;
    network.value = null;
    error.value = null;
    try {
      const fetched = await fetchCity(`${import.meta.env.BASE_URL}${servedAddressOf(asked, 'network')}`);
      if (city.value === asked) network.value = markRaw(fetched);
    } catch (error_) {
      if (city.value === asked) error.value = error_ instanceof Error ? error_.message : String(error_);
    }
  };

  return {
    // State
    city,
    network,
    error,
    // Actions
    LOAD,
  };
});
