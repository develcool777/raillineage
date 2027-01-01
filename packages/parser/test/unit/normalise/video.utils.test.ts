import { describe, expect, test } from 'vitest';
import { videoOf } from '../../../src/normalise/video.utils';
import { planId } from '../../support/ids.utils';

describe('VideoUtils', () => {
  describe('videoOf', () => {
    test("gives a project each part it leaves out, no words said and none of its thumbnail's given, and keeps each it gives", () => {
      expect(videoOf({}, 'test', null)).toEqual({ id: 'test', plan: null, narration: [], closing: [], thumbnail: { title: null, year: null, hook: null } });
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
      });
    });
  });
});
