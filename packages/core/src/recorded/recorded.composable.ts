import { onBeforeUnmount, onMounted } from 'vue';
import type { RecordedWindow, VideoPageHandle } from './videoPage.types';

/**
 * Offers the Chrome that draws the page its handle, where it looks for it, on the page's `window`
 * (`RecordedWindow`): from when the page is mounted until it is taken down. An effect, and nothing else, the
 * one both apps offer theirs with: what the handle says is the app's, from its stores. Client only: call it from
 * the page the Chrome draws, or from the component on it that mounts the map.
 *
 * @param handle - Where the page is, how to start it, whether its frame is drawn, and what it asks to be heard.
 */
export const useRecordedPage = (handle: VideoPageHandle): void => {
  onMounted(() => {
    (window as Window & RecordedWindow).raillineageVideo = handle;
  });

  onBeforeUnmount(() => {
    delete (window as Window & RecordedWindow).raillineageVideo;
  });
};
