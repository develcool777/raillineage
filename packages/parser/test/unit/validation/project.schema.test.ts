import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import type { Project } from '../../../src/format/project.types';
import type { Pronunciations } from '../../../src/format/video.types';
import { parseProject, parsePronunciations, projectShape, pronunciationsShape } from '../../../src/validation/project.schema';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { asCity, lineId, planId } from '../../support/ids.utils';

/** The test's city, which has one plan, `extension`. */
const CITY = asCity(plannedNetwork());

/** A video that ends on the city's plan, saying something over it and over its end card, with a hook on its thumbnail. */
const PROJECT: Project = {
  plan: 'extension',
  narration: ['The city plans it.', 'It runs on to D.'],
  closing: ['It adds two stations.'],
  thumbnail: { hook: 'WHAT IF?' },
};

/**
 * The problems the check reports of a project of the test's city.
 *
 * @param project - A project, as its file is written.
 * @returns Each problem's message; none for a sound one.
 */
const problemsOf = (project: unknown): string[] => {
  try {
    parseProject(project, CITY, 'test');
    return [];
  } catch (error) {
    return (error as { issues: { message: string }[] }).issues.map(issue => issue.message);
  }
};

describe('ProjectSchema', () => {
  describe('parseProject', () => {
    test("reads a video that ends on one of its city's plans, with its words and its thumbnail's, each part left out its default", () => {
      expect(parseProject(PROJECT, CITY, 'test-extension')).toEqual({
        id: 'test-extension',
        plan: planId('extension'),
        narration: ['The city plans it.', 'It runs on to D.'],
        closing: ['It adds two stations.'],
        thumbnail: { title: null, year: null, hook: 'WHAT IF?' },
        youtube: null,
      });
      expect(parseProject({}, CITY, 'test')).toEqual({
        id: 'test',
        plan: null,
        narration: [],
        closing: [],
        thumbnail: { title: null, year: null, hook: null },
        youtube: null,
      });
    });

    test('reads its page on YouTube, each chapter at a point of the video: each of its parts, a day of its history or a line its plan builds on', () => {
      const parts = ['title', 'history', 'today', 'numbers', 'plan', 'finale', 'end', 'outro'].map(part => ({ title: `Its ${part}`, part }));
      const chapters = [{ title: 'It opens', day: '1900-01-01' }, ...parts, { title: 'On to D', line: 'red' }];
      const youtube = { titles: ['Test Metro 2070'], description: ['What if?', ['Red: on to D'], { chapters }], tags: ['test metro', 'metro 2070'] };
      expect(parseProject({ ...PROJECT, youtube }, CITY, 'test').youtube).toEqual({
        titles: ['Test Metro 2070'],
        description: [
          'What if?',
          'Red: on to D',
          { chapters: [{ title: 'It opens', day: Date.UTC(1900, 0, 1) }, ...parts, { title: 'On to D', line: lineId('red') }] },
        ],
        tags: ['test metro', 'metro 2070'],
      });
    });

    test.each([
      ['a plan its city has not', { ...PROJECT, plan: 'elsewhere' }, ['plan elsewhere: the city has no such plan']],
      [
        'words said over no plan',
        { narration: PROJECT.narration, closing: PROJECT.closing },
        ['narration: said over its plan, and it plays none', "closing: said over its plan's end card, and it plays no plan"],
      ],
      ['words with no sentence', { ...PROJECT, narration: [] }, ['Too small: expected array to have >=1 items']],
      ['a sentence left blank', { ...PROJECT, closing: ['It adds two stations.', '  '] }, ['Too small: expected string to have >=1 characters']],
      ["a thumbnail's words left blank", { ...PROJECT, thumbnail: { hook: ' ' } }, ['Too small: expected string to have >=1 characters']],
      [
        'a key it does not know, at any depth',
        { ...PROJECT, title: 'Test 2070', thumbnail: { hok: 'WHAT IF?' } },
        ['Unrecognized key: "hok"', 'Unrecognized key: "title"'],
      ],
    ])('refuses %s', (_, project, problems) => {
      expect(problemsOf(project)).toEqual(problems);
    });

    /**
     * A project with a page on YouTube listing some chapters.
     *
     * @param chapters - The chapters, as written.
     * @param plan - The plan it plays; none for its history alone.
     * @returns The project.
     */
    const listing = (chapters: unknown[], plan: string | null = 'extension') => ({
      ...(plan !== null && { plan }),
      youtube: { titles: ['Test Metro'], description: ['What if?', { chapters }] },
    });
    const PARAGRAPH =
      'a paragraph is its text, its lines, or its chapters, each its title, and one point it starts at: a part of the video (part), a day of its history (day) or a line of its plan (line)';

    test.each([
      ['a page with no title', { youtube: { titles: [] } }, ['Too small: expected array to have >=1 items']],
      [
        'a paragraph, a line or a tag left blank',
        { youtube: { titles: ['Test'], description: [' ', ['A', ' ']], tags: [' '] } },
        [
          'Too small: expected string to have >=1 characters',
          'Too small: expected string to have >=1 characters',
          'Too small: expected string to have >=1 characters',
        ],
      ],
      ['a chapter at no point', listing([{ title: 'A' }]), [PARAGRAPH]],
      ['a chapter at two points', listing([{ title: 'B', part: 'title', day: '1900-01-01' }]), [PARAGRAPH]],
      ['a chapter at a part no video has', listing([{ title: 'C', part: 'middle' }]), [PARAGRAPH]],
      ['a paragraph none of the three', { youtube: { titles: ['Test'], description: [7] } }, [PARAGRAPH]],
      [
        "a chapter's day not written as a day, and its title left blank",
        listing([
          { title: 'A', day: '1900-1-1' },
          { title: ' ', part: 'title' },
        ]),
        ['expected YYYY-MM-DD', 'Too small: expected string to have >=1 characters'],
      ],
      [
        'the chapters listed twice',
        { youtube: { titles: ['Test'], description: [{ chapters: [{ title: 'A', part: 'title' }] }, { chapters: [{ title: 'B', part: 'end' }] }] } },
        ['description: its chapters listed once at most'],
      ],
      ['no chapter listed', listing([]), ['Too small: expected array to have >=1 items']],
      [
        'a chapter at a part only a plan has, or on a line of its plan, in a video that plays none, and no other',
        listing(
          [
            { title: 'Plan', part: 'plan' },
            { title: 'Built', part: 'finale' },
            { title: 'On', line: 'red' },
            { title: 'End', part: 'end' },
            { title: 'Opens', day: '1900-01-01' },
          ],
          null,
        ),
        [
          'chapter "Plan": starts at its plan, and it plays no plan',
          'chapter "Built": starts at its finale, and it plays no plan',
          'chapter "On": starts at its plan\'s line red, and it plays no plan',
        ],
      ],
      [
        'a chapter on a line its plan builds nothing on',
        listing([{ title: 'On', line: 'blue' }]),
        ['chapter "On": starts on line blue, which its plan builds nothing on'],
      ],
    ])('refuses %s', (_, project, problems) => {
      expect(problemsOf(project)).toEqual(problems);
    });

    test("is the format's type, key for key: neither the shape nor the type has a key the other lacks", () => {
      expectTypeOf<z.output<typeof projectShape>>().toEqualTypeOf<Project>();
    });
  });

  describe('parsePronunciations', () => {
    test('reads how the voice says each name, and refuses a name or its sounds left blank', () => {
      expect(parsePronunciations({ D: 'dˈiː' })).toEqual({ D: 'dˈiː' });
      expect(() => parsePronunciations({ D: ' ' })).toThrow('Too small: expected string to have >=1 characters');
      expect(() => parsePronunciations({ ' ': 'dˈiː' })).toThrow('Invalid key in record');
    });

    test("is the format's type", () => {
      expectTypeOf<z.output<typeof pronunciationsShape>>().toEqualTypeOf<Pronunciations>();
    });
  });
});
