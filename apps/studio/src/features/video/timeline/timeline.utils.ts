import type { Film } from '@raillineage/map/film.service';
import type { TimelineSpan } from '~/features/video/timeline/timeline.types';
import type { VideoBeat } from '~/features/video/video.types';

/**
 * The beats a video's timeline lays out, in order: each that lasts, where its film plays it, and where that
 * lies along the timeline, end to end from its start to its end. Ready and over last no time, so neither is
 * along it.
 *
 * @param film - The video's film.
 * @param script - Its script, beat by beat: a shot of the film each.
 * @returns The beats, each with its place in the script, its scene, its start, seconds, and its place and share along the timeline.
 */
export const timelineSpansOf = (film: Film, script: readonly VideoBeat[]): TimelineSpan[] =>
  script.flatMap(({ scene }, place) => {
    const seconds = film.secondsOf(place);
    if (seconds <= 0) return [];
    const start = film.startOf(place);
    return [{ place, scene, start, from: start / film.length, share: seconds / film.length }];
  });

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
