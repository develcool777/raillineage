import { describe, expect, expectTypeOf, test } from 'vitest';
import type { z } from 'zod';
import type { Project } from '../../../src/format/project.types';
import type { Pronunciations } from '../../../src/format/video.types';
import { parseProject, parsePronunciations, projectShape, pronunciationsShape } from '../../../src/validation/project.schema';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { asCity, planId } from '../../support/ids.utils';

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
      });
      expect(parseProject({}, CITY, 'test')).toEqual({
        id: 'test',
        plan: null,
        narration: [],
        closing: [],
        thumbnail: { title: null, year: null, hook: null },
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
