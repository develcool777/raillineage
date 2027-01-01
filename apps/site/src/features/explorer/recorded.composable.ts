import { useRecordedPage } from '@raillineage/core/recorded.composable';
import { recordedStateOf } from '~/features/explorer/explorer.utils';
import { useMapStore } from '~/features/explorer/map/map.store';
import { useTimeStore } from '~/features/explorer/time/time.store';

/**
 * The explorer's handle for a recorder, offered as the video page's is (`useRecordedPage`, `VideoPageHandle`):
 * where it is, how to start it playing, and whether the frame is drawn. An effect, and nothing else; under
 * `pnpm dev` only, as recording is. Client only: call it from the frame, whose map is made on mount.
 */
export const useRecordedExplorer = (): void => {
  if (!import.meta.dev) return;
  const mapStore = useMapStore();
  const timeStore = useTimeStore();

  useRecordedPage({
    state: () =>
      recordedStateOf({
        status: mapStore.map?.status ?? 'loading',
        settled: mapStore.map?.settled ?? false,
        playing: timeStore.playerShown,
        playedOut: timeStore.playedOut,
      }),
    start: () => timeStore.PLAY(),
    drawn: () => mapStore.map?.drawn ?? false,
  });
};
