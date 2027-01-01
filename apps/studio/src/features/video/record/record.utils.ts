import type { ViewMode } from '@raillineage/map/transitMap.types';
import type { VideoCut } from '~/features/video/video.types';
import type { RecordingStatus } from '~/node/recorder/recorder.types';

/**
 * The file a video is saved as: the city, the video (named once where its id starts with the city's), or
 * `-short` for a Short, which plays its history alone; and `-2d` for a flat one.
 *
 * @param city - The city, by its id.
 * @param video - The video, by its id among the city's; `null` for none, the history alone.
 * @param view - In 3D, or flat.
 * @param cut - The whole video, or a Short.
 * @returns The file name (`kyiv-2070.mp4`).
 */
export const videoNameOf = (city: string, video: string | null, view: ViewMode, cut: VideoCut): string => {
  let base = city;
  if (cut === 'short') base = `${city}-short`;
  else if (video !== null) base = video.startsWith(`${city}-`) ? video : `${city}-${video}`;
  return `${base}${view === '2d' ? '-2d' : ''}.mp4`;
};

/**
 * A length of video, as a clock writes it.
 *
 * @param seconds - The length, seconds.
 * @returns It, `9:54`.
 */
export const clockOf = (seconds: number): string => {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

/**
 * How far a recording has got, in a line.
 *
 * @param status - Its status.
 * @returns The line.
 */
export const statusLineOf = (status: RecordingStatus): string => {
  switch (status.phase) {
    case 'starting': {
      return 'Starting Chrome…';
    }
    case 'rehearsing': {
      return `Rehearsing, fetching the map's tiles: ${clockOf(status.seconds)} played`;
    }
    case 'recording': {
      return `Recording: ${clockOf(status.seconds)} of video`;
    }
    case 'encoding': {
      return 'Writing the video…';
    }
    case 'done': {
      return `Saved, ${clockOf(status.seconds)} long`;
    }
    case 'failed': {
      return `Failed: ${status.error ?? 'no reason given'}`;
    }
    case 'cancelled': {
      return 'Cancelled';
    }
  }
};

/**
 * What went wrong with a request to the recorder, as the dev server said it.
 *
 * @param error - What the request threw.
 * @returns What to say.
 */
export const requestErrorOf = (error: unknown): string => {
  if (!(error instanceof Error)) return String(error);
  const said = (error as Error & { data?: { error?: unknown } }).data?.error;
  return typeof said === 'string' ? said : error.message;
};
