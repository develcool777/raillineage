import { describe, expect, test } from 'vitest';
import { composedOf, PLAN, projectOf } from '@test/support/composition.utils';
import { TITLE_MS } from '~/features/video/composition/composition.constants';
import { timecodeOf, timelineSpansOf } from '~/features/video/timeline/timeline.utils';

describe('TimelineUtils', () => {
  describe('timelineSpansOf', () => {
    test('lays out each clip, in order, by its name, where its film plays it, end to end along the timeline from its start to its end', () => {
      const composition = composedOf(projectOf('full'));
      const spans = timelineSpansOf(composition);
      expect(spans.map(span => span.label)).toEqual(['Title', 'History', 'Whole network', 'Numbers', 'End card', 'Outro']);
      expect(spans.map(span => span.place)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(spans[0]).toMatchObject({ start: 0, from: 0, share: TITLE_MS / 1000 / composition.length });
      const ends = spans.map(span => (span.from + span.share).toFixed(12));
      expect(spans.slice(1).map(span => span.from.toFixed(12))).toEqual(ends.slice(0, -1));
      expect(ends.at(-1)).toBe((1).toFixed(12));
      expect(spans.map(span => (span.start / composition.length).toFixed(12))).toEqual(spans.map(span => span.from.toFixed(12)));
    });

    test("lays out a plan's clips after the numbers, and a Short's three", () => {
      expect(
        timelineSpansOf(composedOf(projectOf('full', { plan: PLAN })))
          .map(span => span.label)
          .slice(4),
      ).toEqual(['Plan', 'Whole network', 'End card', 'Outro']);
      expect(timelineSpansOf(composedOf(projectOf('short'))).map(span => span.label)).toEqual(['Title', 'History', 'End card']);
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
