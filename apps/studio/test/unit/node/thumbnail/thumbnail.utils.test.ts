import { planId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import { VIDEOS_FOLDER } from '~/node/recorder/recorder.constants';
import { thumbnailAddressOf, thumbnailOf, thumbnailVideoOf } from '~/node/thumbnail/thumbnail.utils';

/** The folder the command was typed in. */
const TYPED_IN = '/home/someone/raillineage';

describe('ThumbnailUtils', () => {
  describe('thumbnailOf', () => {
    test("takes the city's network today, with its words, from the studio run by pnpm studio, into videos/", () => {
      expect(thumbnailOf(['kyiv'], TYPED_IN)).toEqual({
        city: 'kyiv',
        video: null,
        origin: 'http://localhost:5181',
        out: `${VIDEOS_FOLDER}/kyiv.thumbnail.jpg`,
        words: true,
      });
    });

    test('takes the map alone, with no words, and its words from its video alone, refusing any given', () => {
      expect(thumbnailOf(['kyiv', '--no-words'], TYPED_IN).words).toBe(false);
      expect(() => thumbnailOf(['kyiv', '--hook', 'WHAT IF?'], TYPED_IN)).toThrow("Unknown option '--hook'");
    });

    test('takes one of its videos, an origin and a file named alone or by a path', () => {
      expect(thumbnailOf(['kyiv', '--video', 'kyiv-2070', '--origin', 'http://localhost:5182/'], TYPED_IN)).toEqual({
        city: 'kyiv',
        video: 'kyiv-2070',
        origin: 'http://localhost:5182',
        out: `${VIDEOS_FOLDER}/kyiv-kyiv-2070.thumbnail.jpg`,
        words: true,
      });
      expect(thumbnailOf(['kyiv', '--out', 'cover.jpg'], TYPED_IN).out).toBe(`${VIDEOS_FOLDER}/cover.jpg`);
      expect(thumbnailOf(['kyiv', '--out', 'covers/kyiv.jpg'], TYPED_IN).out).toBe(`${TYPED_IN}/covers/kyiv.jpg`);
    });

    test('says what is wrong for no city, two, or an option it does not know', () => {
      expect(() => thumbnailOf([], TYPED_IN)).toThrow('name one city');
      expect(() => thumbnailOf(['kyiv', 'london'], TYPED_IN)).toThrow('name one city');
      expect(() => thumbnailOf(['kyiv', '--size', '2'], TYPED_IN)).toThrow("Unknown option '--size'");
      expect(() => thumbnailOf(['kyiv', '--origin', 'localhost'], TYPED_IN)).toThrow('--origin takes an address');
    });
  });

  describe('thumbnailVideoOf', () => {
    const VIDEOS = videosOf(videoEndingOn(planId('first')));

    test("finds the video asked for among the city's, and none for none asked", () => {
      expect(thumbnailVideoOf(VIDEOS, 'test-video')).toBe(VIDEOS.videos[0]);
      expect(thumbnailVideoOf(VIDEOS, null)).toBeNull();
    });

    test('says which videos the city has for one it has not', () => {
      const two = { ...VIDEOS, videos: [...VIDEOS.videos, { ...videoEndingOn(null), id: 'test-today' }] };
      expect(() => thumbnailVideoOf(two, 'test-2070')).toThrow('no video test-2070 here: its videos are test-video, test-today');
      expect(() => thumbnailVideoOf(videosOf(null), 'test-2070')).toThrow('no video test-2070 here: it has none');
    });
  });

  describe('thumbnailAddressOf', () => {
    test("opens the city's thumbnail in the studio, asking for its video and its words as the thumbnail does", () => {
      const thumbnail = thumbnailOf(['kyiv', '--video', 'kyiv-2070'], TYPED_IN);
      expect(thumbnailAddressOf(thumbnail)).toBe('http://localhost:5181/kyiv/thumbnail?video=kyiv-2070');
      expect(thumbnailAddressOf({ ...thumbnail, video: null, words: false })).toBe('http://localhost:5181/kyiv/thumbnail?words=0');
      expect(thumbnailAddressOf({ ...thumbnail, video: null })).toBe('http://localhost:5181/kyiv/thumbnail');
    });
  });
});
