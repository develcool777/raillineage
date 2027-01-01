import { describe, expect, test } from 'vitest';
import { videoOf } from '../../../src/normalise/video.utils';
import { lineId, planId } from '../../support/ids.utils';

describe('VideoUtils', () => {
  describe('videoOf', () => {
    test("gives a project each part it leaves out, no words said and none of its thumbnail's given, and keeps each it gives", () => {
      expect(videoOf({}, 'test', null)).toEqual({
        id: 'test',
        plan: null,
        narration: [],
        closing: [],
        thumbnail: { title: null, year: null, hook: null },
        youtube: null,
      });
      const written = {
        plan: 'extension',
        narration: ['It runs on.'],
        closing: ['It adds one.'],
        thumbnail: { title: 'TEST METRO', year: '2070', hook: 'WHAT IF?' },
      };
      expect(videoOf(written, 'test-extension', planId('extension'))).toEqual({
        id: 'test-extension',
        plan: planId('extension'),
        narration: ['It runs on.'],
        closing: ['It adds one.'],
        thumbnail: { title: 'TEST METRO', year: '2070', hook: 'WHAT IF?' },
        youtube: null,
      });
    });

    test("reads its YouTube page's paragraphs as they read, a day its UTC midnight, and none of its description and tags where it gives none", () => {
      const youtube = {
        titles: ['Test Metro', 'Test Metro 2070'],
        description: [
          'What if?',
          ['Red: on to D', 'Blue: new'],
          {
            chapters: [
              { title: 'Intro', part: 'title' as const },
              { title: 'It opens', day: '1900-01-01' },
              { title: 'On to D', line: lineId('red') },
            ],
          },
        ],
        tags: ['test metro'],
      };
      expect(videoOf({ plan: 'extension', youtube }, 'test', planId('extension')).youtube).toEqual({
        titles: ['Test Metro', 'Test Metro 2070'],
        description: [
          'What if?',
          'Red: on to D\nBlue: new',
          {
            chapters: [
              { title: 'Intro', part: 'title' },
              { title: 'It opens', day: Date.UTC(1900, 0, 1) },
              { title: 'On to D', line: lineId('red') },
            ],
          },
        ],
        tags: ['test metro'],
      });
      expect(videoOf({ youtube: { titles: ['Test Metro'] } }, 'test', null).youtube).toEqual({ titles: ['Test Metro'], description: [], tags: [] });
    });
  });
});
