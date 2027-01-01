import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { videoFilmOf } from '~/features/video/film.utils';
import { timecodeOf, timelineSpansOf } from '~/features/video/timeline/timeline.utils';
import { SCENE_MS } from '~/features/video/video.constants';
import { videoScriptOf } from '~/features/video/video.utils';
import { narrationOf } from '~/features/video/voice/voice.utils';

describe('TimelineUtils', () => {
  describe('timelineSpansOf', () => {
    test('lays out each beat that lasts, in order, where its film plays it, end to end along the timeline from its start to its end: ready and over at no time', () => {
      const script = videoScriptOf(null, 'full');
      const silent = narrationOf([], {});
      const built = NetworkFacts.create(asCity(tinyNetwork()));
      const film = videoFilmOf(
        script,
        { built, planned: null },
        { viewMode: '3d', size: { width: 1920, height: 1080 }, speed: 2 },
        { narration: silent, closing: silent },
      );
      const spans = timelineSpansOf(film, script);
      expect(spans.map(span => span.scene)).toEqual(['title', 'history', 'overview', 'insights', 'end', 'outro']);
      expect(spans.map(span => span.place)).toEqual([1, 2, 3, 4, 5, 6]);
      expect(spans[0]).toMatchObject({ start: 0, from: 0, share: (SCENE_MS.title ?? 0) / 1000 / film.length });
      const ends = spans.map(span => (span.from + span.share).toFixed(12));
      expect(spans.slice(1).map(span => span.from.toFixed(12))).toEqual(ends.slice(0, -1));
      expect(ends.at(-1)).toBe((1).toFixed(12));
      expect(spans.map(span => (span.start / film.length).toFixed(12))).toEqual(spans.map(span => span.from.toFixed(12)));
    });
  });

  describe('timecodeOf', () => {
    test('writes minutes, seconds and hundredths, every frame at 60 a second a time of its own', () => {
      expect([0, 5.4, 65.4, 600, 3599.99].map(timecodeOf)).toEqual(['0:00.00', '0:05.40', '1:05.40', '10:00.00', '59:59.99']);
      const frames = Array.from({ length: 120 }, (_, frame) => timecodeOf(frame / 60));
      expect(new Set(frames).size).toBe(frames.length);
    });

    test('takes a time at a hundredth for it, however its float falls, one under it for the one before, and a time before the start for the start', () => {
      expect([0.2899999, 0.29, 0.07, -0.5].map(timecodeOf)).toEqual(['0:00.28', '0:00.29', '0:00.07', '0:00.00']);
    });
  });
});
