import { useRecordedPage } from '@raillineage/core/recorded.composable';
import { useVideoStore } from '~/features/video/video.store';

/**
 * The video's handle for a recorder, offered as the explorer's is (`useRecordedPage`, `VideoPageHandle`): where
 * the video is, how to start it once ready, whether its frame is drawn, and the sounds it asked for. An effect,
 * and nothing else. Client only: call it from the frame, whose map is made on mount.
 */
export const useRecordedVideo = (): void => {
  const store = useVideoStore();

  useRecordedPage({
    state: () => store.pageState,
    start: () => store.START(),
    drawn: () => store.map?.drawn ?? false,
    sounds: () => store.score.cues,
  });
};
