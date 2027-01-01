import { counted, formatNumber } from '@raillineage/core/counts.utils';
import type { VideoChapter, VideoPoint, YoutubeWords } from '@raillineage/parser/video.types';
import { toIsoDate } from '@raillineage/utils/date.utils';
import type { VideoComposition } from '~/features/video/composition/composition.types';
import { CHAPTERS_HEADING, YOUTUBE_LIMITS, YOUTUBE_REFUSED } from '~/features/video/youtube/youtube.constants';
import type { TimedChapter, YoutubePage } from '~/features/video/youtube/youtube.types';

/**
 * A number of a time as two digits.
 *
 * @param value - The number, 0 to 59.
 * @returns Its digits.
 */
const padded = (value: number): string => String(value).padStart(2, '0');

/**
 * A time into a video as YouTube reads a chapter's: minutes and seconds, `0:06`, and the hours before them past an
 * hour, `1:02:03`.
 *
 * @param seconds - Whole seconds into the video.
 * @returns The time.
 */
export const chapterTimeOf = (seconds: number): string => {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  return hours > 0 ? `${hours}:${padded(minutes)}:${padded(rest)}` : `${minutes}:${padded(rest)}`;
};

/**
 * When a video comes to a point, seconds into it: the start of its part; or the start of the step of the first of
 * its history's changes on its day or after it, or of its plan's on its line, the camera setting off for it.
 *
 * @param point - The point.
 * @param composition - The video composed: its clips and its film.
 * @returns Seconds into the video; `null` where it never comes to it.
 */
const startOf = (point: VideoPoint, { clips, film }: Pick<VideoComposition, 'clips' | 'film'>): number | null => {
  if ('part' in point) return clips.find(clip => clip.part === point.part)?.start ?? null;
  const step = film.steps.find(({ change }) =>
    'day' in point ? change.time !== null && change.time >= point.day : change.time === null && change.line === point.line,
  );
  return step?.start ?? null;
};

/**
 * A point of a video, as a chapter that starts at it is told it never comes to it.
 *
 * @param point - The point.
 * @returns What it is.
 */
const pointSaid = (point: VideoPoint): string => {
  if ('part' in point) return `its ${point.part}`;
  return 'day' in point ? `a change on ${toIsoDate(point.day)} or after it` : `a change of its plan's on line ${point.line}`;
};

/**
 * What YouTube would refuse of a video's chapters, timed: fewer than it shows, the first not at the video's start,
 * one not after the one before it, or one too short, the last lasting until the video ends.
 *
 * @param chapters - The chapters, timed, in the order listed.
 * @param length - How long the video lasts, seconds.
 * @returns Each problem, said.
 */
const chapterProblemsOf = (chapters: readonly TimedChapter[], length: number): string[] => {
  const problems =
    chapters.length < YOUTUBE_LIMITS.chapters ? [`Only ${counted(chapters.length, 'chapter')}: YouTube shows them from ${YOUTUBE_LIMITS.chapters}`] : [];
  const [first] = chapters;
  if (first && first.start > 0) problems.push(`Chapter "${first.title}" starts at ${first.written}: YouTube's first starts at 0:00`);
  for (const [place, chapter] of chapters.entries()) {
    const next = chapters[place + 1];
    if (next && next.start <= chapter.start)
      problems.push(`Chapter "${next.title}" starts at ${next.written}, not after "${chapter.title}" at ${chapter.written}`);
    else if ((next?.start ?? length) - chapter.start < YOUTUBE_LIMITS.chapterSeconds)
      problems.push(
        `Chapter "${chapter.title}" lasts ${Math.floor((next?.start ?? length) - chapter.start)} seconds: YouTube's last ${YOUTUBE_LIMITS.chapterSeconds} at least`,
      );
  }
  return problems;
};

/**
 * What YouTube would refuse of a video's titles or its description, or drop of its tags: more titles than it tests,
 * a title or the description too long or with a character it takes in neither, tags too long in all, counted as
 * YouTube counts them (one after another, a space between each two, one with a space in it quoted), and a tag too
 * long, which it drops. Each is counted as long as a string is, an emoji two: at least as long as YouTube counts it.
 *
 * @param words - The page's words.
 * @param description - The description, written.
 * @returns Each problem, said.
 */
const wordProblemsOf = ({ titles, tags }: YoutubeWords, description: string): string[] => {
  const problems = titles.length > YOUTUBE_LIMITS.titles ? [`${counted(titles.length, 'title')}: YouTube tests ${YOUTUBE_LIMITS.titles} at most`] : [];
  for (const [place, title] of titles.entries()) {
    if (title.length > YOUTUBE_LIMITS.titleCharacters)
      problems.push(`Title ${place + 1}: ${title.length} characters, over YouTube's ${YOUTUBE_LIMITS.titleCharacters}`);
    if (YOUTUBE_REFUSED.test(title)) problems.push(`Title ${place + 1}: YouTube takes no < or > in it`);
  }
  const written = description.length;
  if (written > YOUTUBE_LIMITS.descriptionCharacters)
    problems.push(`Description: ${formatNumber(written)} characters, over YouTube's ${formatNumber(YOUTUBE_LIMITS.descriptionCharacters)}`);
  if (YOUTUBE_REFUSED.test(description)) problems.push('Description: YouTube takes no < or > in it');
  const all = tags.map(tag => (tag.includes(' ') ? `"${tag}"` : tag)).join(' ').length;
  if (all > YOUTUBE_LIMITS.tagsCharacters) problems.push(`Tags: ${all} characters as YouTube counts them, over its ${YOUTUBE_LIMITS.tagsCharacters}`);
  for (const tag of tags)
    if (tag.length > YOUTUBE_LIMITS.tagCharacters) problems.push(`Tag "${tag}": over ${YOUTUBE_LIMITS.tagCharacters} characters, so YouTube drops it`);
  return problems;
};

/**
 * A video's page on YouTube, as it is pasted in: its titles and tags as its project gives them; its description,
 * paragraph by paragraph, a blank line between each two, its chapters under their heading, each at the time the
 * video comes to its point (`startOf`), in whole seconds as YouTube reads them (`chapterTimeOf`), a time a float's
 * hair under a second at it; a chapter the video never comes to left out, and said; and what YouTube would refuse
 * of it or drop (`wordProblemsOf`, `chapterProblemsOf`). Timed from the video's composition, it is the page of the
 * video as it is set up: its speed, its view and the words it says, once they are said.
 *
 * @param words - The page's words, its project's.
 * @param composition - The video composed: its clips, its film and its length.
 * @returns The page.
 */
export const youtubePageOf = (words: YoutubeWords, composition: Pick<VideoComposition, 'clips' | 'film' | 'length'>): YoutubePage => {
  const listed = words.description.find((paragraph): paragraph is { chapters: VideoChapter[] } => typeof paragraph !== 'string')?.chapters ?? [];
  const placed = listed.map(chapter => ({ chapter, start: startOf(chapter, composition) }));
  const chapters = placed.flatMap(({ chapter, start }): TimedChapter[] => {
    if (start === null) return [];
    const whole = Math.floor(start + 1e-6);
    return [{ title: chapter.title, start: whole, written: chapterTimeOf(whole) }];
  });
  const listing = [CHAPTERS_HEADING, ...chapters.map(chapter => `${chapter.written} ${chapter.title}`)].join('\n');
  const description = words.description.map(paragraph => (typeof paragraph === 'string' ? paragraph : listing)).join('\n\n');
  const unmet = placed.flatMap(({ chapter, start }) => (start === null ? [`Chapter "${chapter.title}": the video never comes to ${pointSaid(chapter)}`] : []));
  return {
    titles: words.titles,
    description,
    chapters,
    tags: words.tags.join(', '),
    problems: [...wordProblemsOf(words, description), ...unmet, ...(listed.length > 0 ? chapterProblemsOf(chapters, composition.length) : [])],
  };
};
