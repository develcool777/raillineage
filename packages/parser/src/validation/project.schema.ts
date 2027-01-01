import { z } from 'zod';
import type { City } from '../format/city.types';
import type { CityVideo, Pronunciations } from '../format/video.types';
import { videoOf } from '../normalise/video.utils.ts';
import { isPlanIn } from './ids.utils.ts';

/** What a video says, sentence by sentence: at least one, none blank. */
const sentences = z.array(z.string().trim().min(1)).min(1);

/** A word or a few, not blank. */
const words = z.string().trim().min(1);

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
});

/** How the voice says a city's names: each name, and its sounds, not blank. It is exactly `Pronunciations`, its test tying the two. */
export const pronunciationsShape = z.record(words, words);

/**
 * A video's project, its shape checked and its plan against its city's: one of them, and words said only over a
 * plan it plays, as they are said over nothing else. Every problem is listed.
 *
 * @param city - The city it is a video of.
 * @returns The project's check.
 */
const projectIn = (city: City) =>
  projectShape.superRefine((project, context) => {
    const problem = (message: string) => context.addIssue({ code: 'custom', message });
    if (project.plan === undefined) {
      if (project.narration !== undefined) problem('narration: said over its plan, and it plays none');
      if (project.closing !== undefined) problem("closing: said over its plan's end card, and it plays no plan");
    } else if (!isPlanIn(city, project.plan)) problem(`plan ${project.plan}: the city has no such plan`);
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
