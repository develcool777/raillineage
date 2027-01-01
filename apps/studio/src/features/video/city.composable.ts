import { watch } from 'vue';
import { useCityStore } from '~/features/video/city.store';

/**
 * The city a page shows, fetched as its address names it, and again as it names another (`LOAD`): an effect, and
 * nothing else, what is fetched the store's. Client only: call it from a city's page (`SetupPage`, `PreviewPage`,
 * `ThumbnailPage`).
 *
 * @param city - The city the page's address names, by its id.
 * @returns The city's store.
 */
export const useShownCity = (city: () => string): ReturnType<typeof useCityStore> => {
  const shown = useCityStore();
  watch(
    city,
    asked => {
      void shown.LOAD(asked);
    },
    { immediate: true },
  );
  return shown;
};
