import { useRecordedPage } from '@raillineage/core/recorded.composable';
import { useThumbnailStore } from '~/features/video/thumbnail/thumbnail.store';

/**
 * The thumbnail's handle for the studio's Chrome, offered as the video's is (`useRecordedPage`, `VideoPageHandle`):
 * where it is, ready once its map and its words' type are, and whether its frame is drawn. A still, it plays
 * nothing, so it has nothing to start and asks for no sound. An effect, and nothing else. Client only: call it
 * from the page the thumbnail's command takes (`ThumbnailPage`).
 */
export const useRecordedThumbnail = (): void => {
  const store = useThumbnailStore();

  useRecordedPage({
    state: () => store.pageState,
    drawn: () => store.map?.drawn ?? false,
  });
};
