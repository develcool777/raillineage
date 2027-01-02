import { usePictureStore } from '~/features/pictures/pictures.store';
import { useRecordedPage } from '~/utils/recorded.composable';

/**
 * The picture's handle for the studio's Chrome, offered through the studio's one effect for it (`useRecordedPage`):
 * a still, with nothing to start, ready once its still is made, and drawn once all of it is. Its page's alone
 * (`PicturePage`).
 */
export const useRecordedPicture = (): void => {
  const store = usePictureStore();
  useRecordedPage({ state: () => store.pageState, drawn: () => store.still?.drawn ?? false });
};
