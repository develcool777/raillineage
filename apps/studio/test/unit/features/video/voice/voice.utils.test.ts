import { describe, expect, test } from 'vitest';
import { NARRATION_GAPS } from '~/features/video/voice/voice.constants';
import { narratedPaceOf, narrationOf, spokenSpanOf } from '~/features/video/voice/voice.utils';

describe('VoiceUtils', () => {
  const { lead, breath, tail } = NARRATION_GAPS;

  describe('narrationOf', () => {
    test("says each sentence after the one before it and a breath, from just after the plan's start, and needs the plan to play until a while after the last", () => {
      const narration = narrationOf(['Red runs on.', 'It reaches E.'], { 'Red runs on.': 4, 'It reaches E.': 3 });
      expect(narration.said).toEqual([
        { says: 'Red runs on.', atSeconds: lead },
        { says: 'It reaches E.', atSeconds: lead + 4 + breath },
      ]);
      expect(narration.seconds).toBeCloseTo(lead + 4 + breath + 3 + tail);
    });

    test('needs nothing for no sentences, and no time for one whose length is not known', () => {
      expect(narrationOf([], {})).toEqual({ said: [], seconds: 0 });
      expect(narrationOf(['Red runs on.'], {}).seconds).toBe(lead + tail);
    });
  });

  describe('spokenSpanOf', () => {
    test("says when the words are said, from the first sentence's start to the last one's end, and nothing for none", () => {
      const narration = narrationOf(['Red runs on.', 'It reaches E.'], { 'Red runs on.': 4, 'It reaches E.': 3 });
      expect(spokenSpanOf(narration)).toEqual({ fromMs: lead * 1000, toMs: expect.closeTo((lead + 4 + breath + 3) * 1000) });
      expect(spokenSpanOf(narrationOf([], {}))).toBeNull();
    });
  });

  describe('narratedPaceOf', () => {
    const narration = narrationOf(['Red runs on.'], { 'Red runs on.': 10 - lead - tail });

    test('plays a plan at the pace it was measured at when its narration fits, and slows the whole of it when it would not, so it lasts as long', () => {
      // 13.3 s at a pace of 1.5, longer than the narration's 10.
      expect(narratedPaceOf(1.5, 40 / 3, narration)).toBe(1.5);
      // 6 s at a pace of 1.5: 10 s at a pace of 0.9.
      expect(narratedPaceOf(1.5, 6, narration)).toBeCloseTo(0.9);
      // Nothing said, it keeps its pace, however short it is.
      expect(narratedPaceOf(1.5, 6, narrationOf([], {}))).toBe(1.5);
      expect(narratedPaceOf(1.5, 0, narrationOf([], {}))).toBe(1.5);
    });
  });
});
