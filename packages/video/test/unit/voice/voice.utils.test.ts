import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { VIDEOS_FOLDER } from '../../../src/recorder/recorder.constants.ts';
import { levelOf } from '../../../src/recorder/soundtrack.utils.ts';
import { SENTENCES_ASKED } from '../../../src/voice/voice.constants.ts';
import { clipNameOf, resampledOf, sayingOf, sentencesOf } from '../../../src/voice/voice.utils.ts';

/**
 * A sine, a second long.
 *
 * @param frequency - Its frequency, Hz.
 * @param rate - Its samples a second.
 * @returns Its samples, at full scale.
 */
const sineOf = (frequency: number, rate: number): Float32Array =>
  Float32Array.from({ length: rate }, (_, index) => Math.sin((2 * Math.PI * frequency * index) / rate));

/**
 * How many times a sound crosses zero, twice a cycle.
 *
 * @param samples - The sound.
 * @returns The count.
 */
const crossingsOf = (samples: Float32Array): number =>
  samples.filter((sample, index) => index > 0 && Math.sign(sample) !== Math.sign(samples[index - 1] ?? 0)).length;

describe('VoiceUtils', () => {
  describe('clipNameOf', () => {
    test('names a sentence the same each time, and another sentence otherwise', () => {
      expect(clipNameOf('Line D runs south.')).toBe(clipNameOf('Line D runs south.'));
      expect(clipNameOf('Line D runs south.')).not.toBe(clipNameOf('Line D runs north.'));
      expect(clipNameOf('Line D runs south.')).toMatch(/^[\da-f]{16}$/);
    });
  });

  describe('resampledOf', () => {
    test("brings a sound to another rate as long, at its pitch and its level: speech's 24 kHz to video's 48", () => {
      const resampled = resampledOf(sineOf(1000, 24_000), 24_000, 48_000);
      expect(resampled).toHaveLength(48_000);
      // Away from its ends, where the window reads past the sound.
      const middle = resampled.subarray(4800, 43_200);
      expect(crossingsOf(middle)).toBeCloseTo(1600, -1);
      expect(levelOf(middle)).toBeCloseTo(0, 1);
    });

    test('leaves a sound already at the rate as it is', () => {
      const sound = sineOf(440, 48_000);
      expect(resampledOf(sound, 48_000, 48_000)).toBe(sound);
    });
  });

  describe('sentencesOf', () => {
    test('takes the sentences a request asks the length of, each once', () => {
      expect(sentencesOf({ sentences: ['Line D runs south.', 'And on.', 'Line D runs south.'] })).toEqual(['Line D runs south.', 'And on.']);
      expect(sentencesOf({ sentences: [] })).toEqual([]);
    });

    test('refuses anything but words: no list, too many, a blank one, one too long, one not a string', () => {
      expect(() => sentencesOf(null)).toThrow('say up to');
      expect(() => sentencesOf({ sentences: 'Line D' })).toThrow('say up to');
      expect(() => sentencesOf({ sentences: Array.from({ length: SENTENCES_ASKED.most + 1 }, () => 'A.') })).toThrow('say up to');
      expect(() => sentencesOf({ sentences: [' '] })).toThrow('each sentence is words');
      expect(() => sentencesOf({ sentences: ['A'.repeat(SENTENCES_ASKED.longest + 1)] })).toThrow('each sentence is words');
      expect(() => sentencesOf({ sentences: [7] })).toThrow('each sentence is words');
    });
  });

  describe('sayingOf', () => {
    test('says its words as one sentence, into videos/say.wav, a bare name in videos/, a path from where it was typed', () => {
      expect(sayingOf(['Line', 'D', 'runs', 'south.'], '/home/someone')).toEqual({ text: 'Line D runs south.', out: join(VIDEOS_FOLDER, 'say.wav') });
      expect(sayingOf(['Hello', '--out', 'hello.wav'], '/home/someone').out).toBe(join(VIDEOS_FOLDER, 'hello.wav'));
      expect(sayingOf(['Hello', '--out', 'here/hello.wav'], '/home/someone').out).toBe('/home/someone/here/hello.wav');
    });

    test('refuses no sentence', () => {
      expect(() => sayingOf([' '], '/home/someone')).toThrow('say a sentence');
    });
  });
});
