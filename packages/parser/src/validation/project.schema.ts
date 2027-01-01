import { required } from '@raillineage/utils/required.utils';
import { z } from 'zod';
import type { City } from '../format/city.types';
import type { ProjectChapter } from '../format/project.types';
import type { CityVideo, Pronunciations } from '../format/video.types';
import { videoOf } from '../normalise/video.utils.ts';
import { isPlanIn } from './ids.utils.ts';
import { isoDate, lineId } from './shape.schema.ts';

/** What a video says, sentence by sentence: at least one, none blank. */
const sentences = z.array(z.string().trim().min(1)).min(1);

/** A word or a few, not blank. */
const words = z.string().trim().min(1);

/** A part of a video, as a project names it (`VideoPart`). */
const part = z.enum(['title', 'history', 'today', 'numbers', 'plan', 'finale', 'end', 'outro']);

/** A chapter: its title, and the one point it starts at. */
const chapter = z.union([
  z.strictObject({ title: words, part }),
  z.strictObject({ title: words, day: isoDate }),
  z.strictObject({ title: words, line: lineId }),
]);

/**
 * A paragraph of a description, its text or its lines, or its chapters, at least one. One that is none of them is
 * told what each is, and so is one whose chapter is not a chapter: a union's refusal inside another is the outer
 * one's, as neither of its other kinds is an object (a word left blank, a day not written as one, is told as it is).
 */
const block = z.union([words, z.array(words).min(1), z.strictObject({ chapters: z.array(chapter).min(1) })], {
  error:
    'a paragraph is its text, its lines, or its chapters, each its title, and one point it starts at: a part of the video (part), a day of its history (day) or a line of its plan (line)',
});

/**
 * Whether a paragraph of a description is its chapters.
 *
 * @param paragraph - The paragraph.
 * @returns True if it lists the chapters.
 */
const isChapters = (paragraph: z.output<typeof block>): paragraph is { chapters: ProjectChapter[] } =>
  typeof paragraph === 'object' && !Array.isArray(paragraph);

/** A description, a paragraph at least, its chapters listed once at most: YouTube reads the first list it meets. */
const description = z
  .array(block)
  .min(1)
  .refine(paragraphs => paragraphs.filter(isChapters).length <= 1, 'description: its chapters listed once at most');

/**
 * A video's project's shape, its plan unchecked against its city. It is exactly `Project`, its test tying the two
 * so neither has a key the other lacks, and every part of it refuses a key it does not know: a misspelt one fails
 * rather than vanishing.
 */
export const projectShape = z.strictObject({
  plan: z.string().min(1).exactOptional(),
  narration: sentences.exactOptional(),
  closing: sentences.exactOptional(),
  thumbnail: z.strictObject({ title: words.exactOptional(), year: words.exactOptional(), hook: words.exactOptional() }).exactOptional(),
  youtube: z
    .strictObject({ titles: z.array(words).min(1), description: description.exactOptional(), tags: z.array(words).min(1).exactOptional() })
    .exactOptional(),
});

/** How the voice says a city's names: each name, and its sounds, not blank. It is exactly `Pronunciations`, its test tying the two. */
export const pronunciationsShape = z.record(words, words);

/**
 * What is wrong with a chapter of a video's, against the plan it plays: a part only a plan has (its play and the
 * plan built), or a line of its plan, in a video that plays none, or a line its plan builds nothing on.
 *
 * @param written - The chapter, as written.
 * @param planned - The lines its plan builds on, its sections'; `null` for a video that plays no plan.
 * @returns The problem; `null` for none.
 */
const chapterProblemOf = (written: ProjectChapter, planned: ReadonlySet<string> | null): string | null => {
  if ('day' in written || ('part' in written && written.part !== 'plan' && written.part !== 'finale')) return null;
  const startsAt = 'part' in written ? `its ${written.part}` : `its plan's line ${written.line}`;
  if (planned === null) return `chapter "${written.title}": starts at ${startsAt}, and it plays no plan`;
  return 'line' in written && !planned.has(written.line)
    ? `chapter "${written.title}": starts on line ${written.line}, which its plan builds nothing on`
    : null;
};

/**
 * A video's project, its shape checked and its plan against its city's: one of them; words said only over a plan
 * it plays, as they are said over nothing else; and its chapters each at a point the video comes to
 * (`chapterProblemOf`). Every problem is listed.
 *
 * @param city - The city it is a video of.
 * @returns The project's check.
 */
const projectIn = (city: City) =>
  projectShape.superRefine((project, context) => {
    const problem = (message: string) => context.addIssue({ code: 'custom', message });
    if (project.plan !== undefined && !isPlanIn(city, project.plan)) {
      problem(`plan ${project.plan}: the city has no such plan`);
      return;
    }
    if (project.plan === undefined) {
      if (project.narration !== undefined) problem('narration: said over its plan, and it plays none');
      if (project.closing !== undefined) problem("closing: said over its plan's end card, and it plays no plan");
    }
    const plan = project.plan === undefined ? null : required(city.plans[project.plan], `plan ${project.plan}`);
    const planned = plan && new Set(plan.sections.map(section => section.line));
    const chapters = (project.youtube?.description ?? []).flatMap(paragraph => (isChapters(paragraph) ? paragraph.chapters : []));
    for (const written of chapters) {
      const chapterProblem = chapterProblemOf(written, planned);
      if (chapterProblem !== null) problem(chapterProblem);
    }
  });

/**
 * Validates a video's project, against the city it is a video of, and makes it a video (`videoOf`).
 *
 * @param input - A parsed project JSON.
 * @param city - The city.
 * @param id - Its id: its file's name.
 * @returns The video.
 * @throws Zod's error, with every problem listed.
 */
export const parseProject = (input: unknown, city: City, id: string): CityVideo => {
  const project = projectIn(city).parse(input);
  const plan = project.plan !== undefined && isPlanIn(city, project.plan) ? project.plan : null;
  return videoOf(project, id, plan);
};

/**
 * Validates how the videos' voice says a city's names.
 *
 * @param input - A parsed pronunciations JSON.
 * @returns The sounds, by name.
 * @throws Zod's error, with every problem listed.
 */
export const parsePronunciations = (input: unknown): Pronunciations => pronunciationsShape.parse(input);
