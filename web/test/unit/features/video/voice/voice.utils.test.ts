import { describe, expect, test } from 'vitest';
import { changeAt } from '@test/support/factories/change.utils';
import { VOICE_TAIL_SECONDS } from '~/features/video/voice/voice.constants';
import { leastStepSecondsOf, sentencesSaidIn } from '~/features/video/voice/voice.utils';

describe('VoiceUtils', () => {
  /** A plan's changes: two lines that say something, the second said twice over, and one that says nothing. */
  const CHANGES = [
    changeAt(4, null, { says: 'Red runs on.' }),
    changeAt(5, null),
    changeAt(6, null, { says: 'Green comes.' }),
    changeAt(7, null, { says: 'Green comes.' }),
  ];

  describe('sentencesSaidIn', () => {
    test('says each sentence once, in the order they are said', () => {
      expect(sentencesSaidIn(CHANGES)).toEqual(['Red runs on.', 'Green comes.']);
      expect(sentencesSaidIn([changeAt(0, 1960)])).toEqual([]);
    });
  });

  describe('leastStepSecondsOf', () => {
    test('holds each change that says something as long as its sentence and a breath, by its index; one whose length is not known, for nothing', () => {
      expect(leastStepSecondsOf(CHANGES, { 'Red runs on.': 3 })).toEqual({ 4: 3 + VOICE_TAIL_SECONDS });
      expect(leastStepSecondsOf(CHANGES, { 'Red runs on.': 3, 'Green comes.': 2 })).toEqual({
        4: 3 + VOICE_TAIL_SECONDS,
        6: 2 + VOICE_TAIL_SECONDS,
        7: 2 + VOICE_TAIL_SECONDS,
      });
    });
  });
});
