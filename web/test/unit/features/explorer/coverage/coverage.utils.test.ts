import { describe, expect, test } from 'vitest';
import { coverageDistanceOf } from '~/features/explorer/coverage/coverage.utils';

describe('CoverageUtils', () => {
  describe('coverageDistanceOf', () => {
    test('reads one of the distances coverage counts within, from text or a number, and nothing else', () => {
      expect([coverageDistanceOf('400'), coverageDistanceOf(1200), coverageDistanceOf('800'), coverageDistanceOf('2000')]).toEqual([400, 1200, 800, 2000]);
      expect([coverageDistanceOf('500'), coverageDistanceOf('far'), coverageDistanceOf(undefined)]).toEqual([undefined, undefined, undefined]);
    });
  });
});
