import { onBeforeUnmount, onMounted } from 'vue';
import type { PageHandle, RecordedWindow } from '~/node/chrome/page.types';

/**
 * Offers the studio's Chrome the page's handle, where it looks for it, on the page's `window`
 * (`RecordedWindow`): from when the page is mounted until it is taken down. An effect, and nothing else, the
 * one every page the Chrome draws offers its handle with: what the handle says is the page's, from its store.
 * Call it from the page the Chrome draws, or from the component on it that mounts the map.
 *
 * @param handle - Where the page is, how to start it, whether its frame is drawn, and what it asks to be heard.
 */
export const useRecordedPage = (handle: PageHandle): void => {
  onMounted(() => {
    (window as Window & RecordedWindow).raillineagePage = handle;
  });

  onBeforeUnmount(() => {
    delete (window as Window & RecordedWindow).raillineagePage;
  });
};
