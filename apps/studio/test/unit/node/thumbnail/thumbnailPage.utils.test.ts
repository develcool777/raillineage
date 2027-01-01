import { describe, expect, test } from 'vitest';
import type { ThumbnailAsked } from '~/node/thumbnail/thumbnail.types';
import { thumbnailAskedOf, thumbnailPagePathOf, thumbnailQueryOf } from '~/node/thumbnail/thumbnailPage.utils';

describe('ThumbnailPageUtils', () => {
  describe('thumbnailPagePathOf', () => {
    test("is the city's thumbnail in the studio, its id escaped", () => {
      expect(thumbnailPagePathOf('kyiv')).toBe('/kyiv/thumbnail');
      expect(thumbnailPagePathOf('a b')).toBe('/a%20b/thumbnail');
    });
  });

  describe('thumbnailQueryOf', () => {
    test('says nothing of the network today in its words, and names a video and the map alone', () => {
      expect(thumbnailQueryOf({ video: null, words: true })).toBe('');
      expect(thumbnailQueryOf({ video: 'kyiv-2070', words: false })).toBe('video=kyiv-2070&words=0');
    });

    test('is read back as it was written', () => {
      const asked: ThumbnailAsked[] = [
        { video: null, words: true },
        { video: 'kyiv-2070', words: true },
        { video: 'a&b', words: false },
      ];
      for (const each of asked) expect(thumbnailAskedOf(Object.fromEntries(new URLSearchParams(thumbnailQueryOf(each))))).toEqual(each);
    });
  });

  describe('thumbnailAskedOf', () => {
    test('reads the network today, with its words, where its address asks nothing, and its words for any value but 0', () => {
      expect(thumbnailAskedOf({})).toEqual({ video: null, words: true });
      expect(thumbnailAskedOf({ words: '1' })).toEqual({ video: null, words: true });
    });

    test('reads no video from a value the router gives as a list', () => {
      expect(thumbnailAskedOf({ video: ['kyiv-2070', 'kyiv-2071'] })).toEqual({ video: null, words: true });
    });
  });
});
