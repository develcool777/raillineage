import type { RecordedWindow } from '@raillineage/video/videoPage.types';
import { onBeforeUnmount, onMounted } from 'vue';
import { useVideoStore } from '~/features/video/video.store';

/**
 * The video's handle for a recorder, on the page's `window` (`VideoPageHandle`): where the video is,
 * how to start it once ready, whether its frame is drawn, and the sounds it asked for. An effect, and
 * nothing else. Client only: call it from the frame, whose map is made on mount.
 */
export const useRecordedVideo = (): void => {
  const store = useVideoStore();

  onMounted(() => {
    const page = window as Window & RecordedWindow;
    page.raillineageVideo = {
      state: () => store.pageState,
      start: () => store.START(),
      drawn: () => store.map?.drawn ?? false,
      sounds: () => store.score.cues,
    };
  });

  onBeforeUnmount(() => {
    delete (window as Window & RecordedWindow).raillineageVideo;
  });
};
