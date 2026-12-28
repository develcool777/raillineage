import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import type { CityStory } from '../../../src/format/story.types';
import { parseStory, storySchema } from '../../../src/validation/story.schema';

/** A short story. */
const STORY: CityStory = {
  sections: [
    { id: 'origins', label: 'Origins', title: 'How it began', paragraphs: ['It began.'] },
    { id: 'people', label: 'People', title: 'Who it serves', paragraphs: ['Many.', 'More.'], note: 'Counted once.' },
  ],
  questions: [{ question: 'When?', answer: 'Then.' }],
  sources: [{ title: 'A paper', url: 'https://example.org/paper' }],
};

describe('StorySchema', () => {
  test('accepts chapters, questions and sources', () => {
    expect(parseStory(STORY)).toEqual(STORY);
  });

  test.each([
    ['two chapters of one id', { sections: [STORY.sections[0], STORY.sections[0]] }, 'expected each section to have an id of its own'],
    ['an id no link could say', { sections: [{ ...STORY.sections[0], id: 'The flood' }] }, 'expected an id of lower-case letters, digits and dashes'],
    ['a chapter with nothing to read', { sections: [{ ...STORY.sections[0], paragraphs: [] }] }, 'expected array to have >=1 items'],
    ['text with a space left over', { questions: [{ question: 'When? ', answer: 'Then.' }] }, 'expected no space at either end'],
    ['no source', { sources: [] }, 'expected array to have >=1 items'],
    ['a source that is no address', { sources: [{ title: 'A paper', url: 'a paper' }] }, 'Invalid URL'],
    ['a field it does not know', { author: 'someone' }, 'Unrecognized key'],
  ])('refuses %s', (_, wrong, problem) => {
    expect(() => parseStory({ ...STORY, ...wrong })).toThrow(problem);
  });

  test("is the format's type, key for key: neither the shape nor the type has a key the other lacks", () => {
    expectTypeOf<z.output<typeof storySchema>>().toEqualTypeOf<CityStory>();
  });
});
