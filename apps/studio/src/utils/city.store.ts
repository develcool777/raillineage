import type { City } from '@raillineage/parser/city.types';
import { fetchCity, fetchVideos, servedAddressOf } from '@raillineage/parser/served.utils';
import type { CityVideos } from '@raillineage/parser/video.types';
import { defineStore } from 'pinia';
import { markRaw, ref, shallowRef } from 'vue';
import { PROJECTS_ROUTE } from '~/constants/city.constants';
import { STORE_IDS } from '~/constants/store.constants';

/**
 * The city a page of the studio's shows, fetched in the browser, where the map that draws it runs: its network, as
 * the parser reads it (`fetchCity`), from where the studio serves the data (its base URL joined here: the browser
 * would read a path without it from the page's own address, `/<city>/data/…`); and its videos, each project as
 * the studio's dev server reads it through the parser (`fetchVideos`, `PROJECTS_ROUTE`), with the pronunciations
 * they share. What the setup page lists its videos of, the video plays and its thumbnail words, and the network a
 * picture draws. An answer for a city no longer asked for is dropped.
 */
export const useCityStore = defineStore(STORE_IDS.CITY, () => {
  // ---- State
  /** The city asked for, by its id; `null` before any. */
  const city = ref<string | null>(null);
  /** Its network, once fetched. */
  const network = shallowRef<City | null>(null);
  /** Its videos, once fetched with its network. */
  const videos = shallowRef<CityVideos | null>(null);
  /** Why either could not be fetched; `null` while they come, and once they have. */
  const error = ref<string | null>(null);

  // ---- Actions
  /**
   * Fetches a city's network and its videos, the ones before let go at once.
   *
   * @param asked - The city, by its id.
   */
  const LOAD = async (asked: string) => {
    city.value = asked;
    network.value = null;
    videos.value = null;
    error.value = null;
    try {
      const [fetched, filmed] = await Promise.all([
        fetchCity(`${import.meta.env.BASE_URL}${servedAddressOf(asked, 'network')}`),
        fetchVideos(`${PROJECTS_ROUTE}/${encodeURIComponent(asked)}`),
      ]);
      if (city.value !== asked) return;
      network.value = markRaw(fetched);
      videos.value = markRaw(filmed);
    } catch (error_) {
      if (city.value === asked) error.value = error_ instanceof Error ? error_.message : String(error_);
    }
  };

  return {
    // State
    city,
    network,
    videos,
    error,
    // Actions
    LOAD,
  };
});
