import { hiddenNetwork } from '@raillineage/engine/testing/hiddenNetwork';
import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { describe, expect, test } from 'vitest';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import { VIDEOS_FOLDER } from '~/node/recorder/recorder.constants';
import { BARE_SOURCE_LAYERS, THUMBNAIL_YELLOW, WORDS_SIZES } from '~/node/thumbnail/thumbnail.constants';
import type { PageSize, PictureArea } from '~/node/thumbnail/thumbnail.types';
import {
  bareStyleOf,
  fittingSizeOf,
  framingOf,
  pagePixelOf,
  thumbnailAddressOf,
  thumbnailNetworkOf,
  thumbnailOf,
  thumbnailVideoOf,
  wordsLayerOf,
  wordsOf,
} from '~/node/thumbnail/thumbnail.utils';

/** The folder the command was typed in. */
const TYPED_IN = '/home/someone/raillineage';

/** A page, and the right part of it a network fills. */
const PAGE: PageSize = { width: 512, height: 288 };
const AREA: PictureArea = { left: 0.4, right: 0.95, top: 0.1, bottom: 0.9 };

/** A city's extent, wider than tall: about 25 km by 15 km. */
const EXTENT: Bounds = [
  [30.35, 50.38],
  [30.7, 50.52],
];

describe('ThumbnailUtils', () => {
  describe('thumbnailOf', () => {
    test("takes the city's network today, with its words, from the app run by pnpm dev, into videos/", () => {
      expect(thumbnailOf(['kyiv'], TYPED_IN)).toEqual({
        city: 'kyiv',
        video: null,
        origin: 'http://localhost:5180',
        out: `${VIDEOS_FOLDER}/kyiv.thumbnail.jpg`,
        words: true,
      });
    });

    test('takes the map alone, with no words, and its words from its video alone, refusing any given', () => {
      expect(thumbnailOf(['kyiv', '--no-words'], TYPED_IN).words).toBe(false);
      expect(() => thumbnailOf(['kyiv', '--hook', 'WHAT IF?'], TYPED_IN)).toThrow("Unknown option '--hook'");
    });

    test('takes one of its videos, an origin and a file named alone or by a path', () => {
      expect(thumbnailOf(['kyiv', '--video', 'kyiv-2070', '--origin', 'http://localhost:3000/'], TYPED_IN)).toEqual({
        city: 'kyiv',
        video: 'kyiv-2070',
        origin: 'http://localhost:3000',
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

  describe('wordsOf', () => {
    test("writes the network's name as the title, and the year in the plan's name, or the year it opened, with no hook, for a video that gives none, or none", () => {
      const named = planOnlyNetwork();
      // Its first plan named with a year, as a city's long-range plan often is.
      Object.assign(Object.values(named.plans ?? {})[0] ?? {}, { name: 'Test 2070' });
      const first = videoEndingOn(planId('first'));
      expect(wordsOf(thumbnailNetworkOf(asCity(named), planId('first')).facts, first)).toEqual({ title: 'METRO', year: '2070', hook: null });
      expect(wordsOf(thumbnailNetworkOf(asCity(planOnlyNetwork()), planId('second')).facts, first)).toEqual({ title: 'METRO', year: null, hook: null });
      // Its first line opened in 1900, the year after its history starts.
      expect(wordsOf(thumbnailNetworkOf(asCity(tinyNetwork()), null).facts, null)).toEqual({ title: 'METRO', year: '1900', hook: null });
    });

    test("takes its video's project's words over its own", () => {
      const video = { ...videoEndingOn(planId('first')), thumbnail: { title: 'Test subway', year: '2099', hook: 'WHAT IF?' } };
      expect(wordsOf(thumbnailNetworkOf(asCity(planOnlyNetwork()), planId('first')).facts, video)).toEqual({
        title: 'TEST SUBWAY',
        year: '2099',
        hook: 'WHAT IF?',
      });
    });
  });

  describe('fittingSizeOf', () => {
    test('writes a short line as large as asked, a long one smaller to fit, never below the smallest', () => {
      expect(fittingSizeOf('WHAT IF?', WORDS_SIZES.hook)).toBe(WORDS_SIZES.hook);
      expect(fittingSizeOf('COULD THIS HAPPEN?', WORDS_SIZES.hook)).toBeLessThan(WORDS_SIZES.hook);
      expect(fittingSizeOf('A HOOK FAR TOO LONG FOR ANY THUMBNAIL AT ALL', WORDS_SIZES.hook)).toBe(WORDS_SIZES.smallest);
    });
  });

  describe('wordsLayerOf', () => {
    test('writes the title, the year in yellow and the hook, with the mark, scaled onto the page, its text escaped', () => {
      const layer = wordsLayerOf({ title: 'KYIV <METRO>', year: '2070', hook: 'WHAT IF?' }, PAGE);
      expect(layer).toContain('transform: scale(0.4)');
      expect(layer).toContain('>KYIV &lt;METRO&gt;</p>');
      expect(layer).toContain(`color: ${THUMBNAIL_YELLOW};">2070</p>`);
      expect(layer).toContain('>WHAT IF?</p>');
      expect(layer).toContain('Rail<span');
    });

    test('leaves out a line it has no words for', () => {
      expect(wordsLayerOf({ title: 'METRO', year: null, hook: null }, PAGE)).not.toContain(THUMBNAIL_YELLOW);
    });
  });

  describe('thumbnailNetworkOf', () => {
    test('frames the box round the track the explorer opens on, without the lines it opens without', () => {
      expect(thumbnailNetworkOf(asCity(tinyNetwork()), null)).toMatchObject({
        facts: { plan: null },
        extent: [
          [0, 51.5],
          [0.0432, 51.5],
        ],
      });
      // Its grey line, hidden at first, runs on east to 0.0576.
      expect(thumbnailNetworkOf(asCity(hiddenNetwork()), null).extent).toEqual([
        [0, 51.5],
        [0.0432, 51.5],
      ]);
    });

    test('builds the plan asked for on the network, and frames its track as built', () => {
      const { facts, extent } = thumbnailNetworkOf(asCity(planOnlyNetwork()), planId('first'));
      const [[west, south], [east, north]] = extent;
      expect(facts.plan).toBe('first');
      expect([west, east, north]).toEqual([30, 30.02, 50.01]);
      // Its first station is at 50 north: the track built from it curves a little south of it.
      expect(south).toBeCloseTo(50, 3);
    });

    test('says to name a video of one of its plans for a network never built', () => {
      expect(() => thumbnailNetworkOf(asCity(planOnlyNetwork()), null)).toThrow(
        'no track to frame: a network never built shows only as a video of one of its plans ends on it (--video)',
      );
    });
  });

  describe('framingOf', () => {
    test('fits the box whole in its part of the page, filling it one way, centred both ways', () => {
      const framing = framingOf(EXTENT, PAGE, AREA);
      const pixels = EXTENT.map(point => pagePixelOf(point, framing, PAGE));
      const across = pixels.map(([x]) => x);
      const down = pixels.map(([, y]) => y);
      const [left, right, top, bottom] = [Math.min(...across), Math.max(...across), Math.min(...down), Math.max(...down)];
      expect(left).toBeGreaterThanOrEqual(AREA.left * PAGE.width - 0.01);
      expect(right).toBeLessThanOrEqual(AREA.right * PAGE.width + 0.01);
      expect(top).toBeGreaterThanOrEqual(AREA.top * PAGE.height - 0.01);
      expect(bottom).toBeLessThanOrEqual(AREA.bottom * PAGE.height + 0.01);
      // Wider than tall, so it fills the area's width; its middle is the area's middle.
      expect(right - left).toBeCloseTo((AREA.right - AREA.left) * PAGE.width, 6);
      expect((left + right) / 2).toBeCloseTo(((AREA.left + AREA.right) / 2) * PAGE.width, 6);
      expect((top + bottom) / 2).toBeCloseTo(((AREA.top + AREA.bottom) / 2) * PAGE.height, 6);
    });

    test('zooms no deeper than a street for a box that is a point', () => {
      const point: LngLat = [30.5, 50.45];
      expect(framingOf([point, point], PAGE, AREA).zoom).toBe(15);
    });
  });

  describe('thumbnailAddressOf', () => {
    test("opens the city's explorer map only, at the framing, at a plan's end if it shows one", () => {
      const framing = { zoom: 9.0123, center: [30.39412, 50.43381] as LngLat };
      const thumbnail = thumbnailOf(['kyiv'], TYPED_IN);
      expect(thumbnailAddressOf(thumbnail, null, framing)).toBe('http://localhost:5180/kyiv/?map=9.01/50.43381/30.39412&mapOnly=1');
      expect(thumbnailAddressOf(thumbnail, planId('kyiv-2070'), framing)).toBe(
        'http://localhost:5180/kyiv/?plan=kyiv-2070&at=plan&map=9.01/50.43381/30.39412&mapOnly=1',
      );
    });
  });

  describe('bareStyleOf', () => {
    test('keeps land and water, leaving out roads, buildings, borders and every layer that writes a name, and the rest of the style as it is', () => {
      const style = {
        version: 8,
        layers: [
          { id: 'background' },
          { id: 'water', 'source-layer': 'water' },
          { id: 'park', 'source-layer': 'park' },
          { id: 'roads', 'source-layer': 'transportation' },
          { id: 'buildings', 'source-layer': 'building' },
          { id: 'river names', 'source-layer': 'waterway', layout: { 'text-field': '{name}' } },
        ],
      };
      expect(bareStyleOf(style)).toEqual({
        version: 8,
        layers: [{ id: 'background' }, { id: 'water', 'source-layer': 'water' }, { id: 'park', 'source-layer': 'park' }],
      });
      expect(BARE_SOURCE_LAYERS.has('place')).toBe(true);
    });
  });
});
