import { useThumbnailStore } from '~/features/video/thumbnail/thumbnail.store';
import { useRecordedPage } from '~/utils/recorded.composable';

/**
 * The thumbnail's handle for the studio's Chrome, offered as the video's is (`useRecordedPage`, `PageHandle`):
 * where it is, ready once its map and its words' type are, and whether its frame is drawn. A still, it plays
 * nothing, so it has nothing to start and asks for no sound. An effect, and nothing else. Call it from the page
 * the thumbnail's command takes (`ThumbnailPage`).
 */
export const useRecordedThumbnail = (): void => {
  const store = useThumbnailStore();

  useRecordedPage({
    state: () => store.pageState,
    drawn: () => store.map?.drawn ?? false,
  });
};
