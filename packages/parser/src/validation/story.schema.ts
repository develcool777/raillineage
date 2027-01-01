import { z } from 'zod';
import type { CityStory } from '../format/story.types';

/** Text with something in it, and no space left at its ends. */
const text = z
  .string()
  .min(1)
  .refine(written => written === written.trim(), 'expected no space at either end');

/** A chapter: named, and with something to read. */
const section = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/, 'expected an id of lower-case letters, digits and dashes'),
  label: text,
  title: text,
  paragraphs: z.array(text).min(1),
  note: text.exactOptional(),
});

/**
 * A story: its chapters, the questions it answers, and where its facts come from. It is exactly
 * `CityStory`, its test tying the two so neither has a key the other lacks, and it refuses a key it does
 * not know.
 */
export const storySchema = z.strictObject({
  sections: z
    .array(section)
    .min(1)
    .refine(sections => new Set(sections.map(({ id }) => id)).size === sections.length, 'expected each section to have an id of its own'),
  questions: z.array(z.strictObject({ question: text, answer: text })),
  sources: z.array(z.strictObject({ title: text, url: z.url({ protocol: /^https$/ }) })).min(1),
});

/**
 * Validates a city's story.
 *
 * @param input - A parsed story JSON.
 * @returns The story, typed.
 * @throws {z.ZodError} With every problem listed.
 */
export const parseStory = (input: unknown): CityStory => storySchema.parse(input);
