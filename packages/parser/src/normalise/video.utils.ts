import { toTimestamp } from '@raillineage/utils/date.utils';
import type { PlanId } from '../format/network.types';
import type { Project, ProjectBlock, ProjectChapter } from '../format/project.types';
import type { CityVideo, VideoChapter, YoutubeWords } from '../format/video.types';

/**
 * A chapter as everything past the parser reads it: a day its UTC midnight.
 *
 * @param chapter - The chapter, as written.
 * @returns The chapter.
 */
const chapterOf = (chapter: ProjectChapter): VideoChapter => ('day' in chapter ? { title: chapter.title, day: toTimestamp(chapter.day) } : chapter);

/**
 * A paragraph of a description as everything past the parser reads it: its lines one under another, each after a
 * line break; or its chapters.
 *
 * @param paragraph - The paragraph, as written.
 * @returns The paragraph.
 */
const paragraphOf = (paragraph: ProjectBlock): YoutubeWords['description'][number] => {
  if (typeof paragraph === 'string') return paragraph;
  if (Array.isArray(paragraph)) return paragraph.join('\n');
  return { chapters: paragraph.chapters.map(chapterOf) };
};

/**
 * A video's page on YouTube as everything past the parser reads it (`YoutubeWords`): its paragraphs as they read
 * (`paragraphOf`), no description and no tags where it gives none.
 *
 * @param youtube - The page, as written.
 * @returns The page's words.
 */
const youtubeOf = (youtube: NonNullable<Project['youtube']>): YoutubeWords => ({
  titles: youtube.titles,
  description: (youtube.description ?? []).map(paragraphOf),
  tags: youtube.tags ?? [],
});

/**
 * A video's project as everything past the parser reads it (`CityVideo`): every part it leaves out given its
 * default, no words said, none of the thumbnail's given and no page on YouTube; its page's as they read
 * (`youtubeOf`). Whatever reads a project reads it so, once it is checked (`parseProject`).
 *
 * @param project - The project, as written: its shape sound.
 * @param id - Its id: its file's name.
 * @param plan - The plan it plays, as its city's: the one it names, checked; `null` for none.
 * @returns The video.
 */
export const videoOf = (project: Project, id: string, plan: PlanId | null): CityVideo => ({
  id,
  plan,
  narration: project.narration ?? [],
  closing: project.closing ?? [],
  thumbnail: { title: project.thumbnail?.title ?? null, year: project.thumbnail?.year ?? null, hook: project.thumbnail?.hook ?? null },
  youtube: project.youtube ? youtubeOf(project.youtube) : null,
});
