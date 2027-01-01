import { useVideoStore } from '~/features/video/video.store';
import { useRecordedPage } from '~/utils/recorded.composable';

/**
 * The video's handle for a recorder, offered as every page the studio's Chrome draws offers its own
 * (`useRecordedPage`, `PageHandle`): where the video is, how to start it once ready, whether its frame is drawn,
 * and the sounds it asked for. An effect, and nothing else. Call it from the page a recorder records, the video
 * alone (`PreviewPage`).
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
