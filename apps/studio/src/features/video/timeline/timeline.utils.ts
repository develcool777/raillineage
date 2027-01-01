import type { VideoComposition } from '~/features/video/composition/composition.types';
import { CLIP_LABELS } from '~/features/video/timeline/timeline.constants';
import type { TimelineSpan } from '~/features/video/timeline/timeline.types';

/**
 * A video's clips as its timeline lays them out, in order: each where its film plays it, and where that lies
 * along the timeline, end to end from its start to its end.
 *
 * @param composition - The video composed: its clips, placed, and its length.
 * @returns The clips, each with its place, what it is called, its start, seconds, and its place and share along the timeline.
 */
export const timelineSpansOf = ({ clips, length }: Pick<VideoComposition, 'clips' | 'length'>): TimelineSpan[] =>
  clips.map(({ place, part, start, seconds }) => ({ place, label: CLIP_LABELS[part], start, from: start / length, share: seconds / length }));

/**
 * A time of a video as its timeline writes it: minutes, seconds and hundredths, `1:05.40`, every frame at
 * 60 a second a time of its own.
 *
 * @param seconds - Seconds into it.
 * @returns The time.
 */
export const timecodeOf = (seconds: number): string => {
  // A time at a hundredth can come a float's hair under it, a hundred times over (0.29 s is 28.999…): it is at it.
  const hundredths = Math.floor(Math.max(0, seconds) * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const rest = hundredths - minutes * 6000;
  return `${minutes}:${String(Math.floor(rest / 100)).padStart(2, '0')}.${String(rest % 100).padStart(2, '0')}`;
};
