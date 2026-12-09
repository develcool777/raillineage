import { describe, expect, test } from 'vitest';
import { TONE_FLOOR } from '../../../src/recorder/recorder.constants.ts';
import { envelopeAt, soundtrackOf, wavOf } from '../../../src/recorder/soundtrack.utils.ts';
import type { Tone } from '../../../src/recorder/videoPage.types.ts';

/** Few samples a second, so a soundtrack is short to check. */
const RATE = 1000;

/** A tone of one partial: 100 Hz, rising over 10 ms, dying away over 90. */
const TONE: Tone = { partials: [{ hz: 100, level: 1 }], attackMs: 10, releaseMs: 90 };

/**
 * The loudest a stretch of samples is.
 *
 * @param samples - The samples.
 * @returns Its peak.
 */
const peakOf = (samples: Float32Array): number => Math.max(0, ...samples.map(Math.abs));

describe('SoundtrackUtils', () => {
  describe('envelopeAt', () => {
    test('rises straight over the attack, then dies away by the same share each moment to the floor at its end', () => {
      expect(envelopeAt(TONE, 0)).toBe(0);
      expect(envelopeAt(TONE, 0.005)).toBe(0.5);
      expect(envelopeAt(TONE, 0.01)).toBe(1);
      expect(envelopeAt(TONE, 0.055)).toBeCloseTo(Math.sqrt(TONE_FLOOR));
      expect(envelopeAt(TONE, 0.1)).toBeCloseTo(TONE_FLOOR);
    });

    test('holds at full over its hold, then dies away as one without', () => {
      const held: Tone = { ...TONE, holdMs: 200 };
      expect(envelopeAt(held, 0.01)).toBe(1);
      expect(envelopeAt(held, 0.15)).toBe(1);
      expect(envelopeAt(held, 0.255)).toBeCloseTo(Math.sqrt(TONE_FLOOR));
      expect(envelopeAt(held, 0.3)).toBeCloseTo(TONE_FLOOR);
    });
  });

  describe('soundtrackOf', () => {
    test('is as long as the video, silent but where a sound is, from its time moved by the offset', () => {
      const samples = soundtrackOf([{ atMs: 300, tone: TONE, gain: 0.5 }], { seconds: 1, sampleRate: RATE, offsetMs: -100 });
      expect(samples).toHaveLength(RATE);
      expect(peakOf(samples.subarray(0, 200))).toBe(0);
      expect(peakOf(samples.subarray(200, 300))).toBeGreaterThan(0.3);
      expect(peakOf(samples.subarray(300))).toBe(0);
    });

    test('sums sounds that meet, keeping them within full scale, and leaves out what falls past its end or before its start', () => {
      const loud = { atMs: 0, tone: TONE, gain: 1 };
      const samples = soundtrackOf([loud, loud, loud, { ...loud, atMs: 950 }, { ...loud, atMs: 2000 }], { seconds: 1, sampleRate: RATE, offsetMs: 0 });
      expect(peakOf(samples)).toBeLessThan(1);
      expect(peakOf(samples.subarray(0, 100))).toBeGreaterThan(peakOf(soundtrackOf([loud], { seconds: 1, sampleRate: RATE, offsetMs: 0 })));
      expect(peakOf(samples.subarray(950))).toBeGreaterThan(0);
      // Started 50 ms before it: heard from 50 ms in, never from its start.
      const late = soundtrackOf([loud], { seconds: 1, sampleRate: RATE, offsetMs: -50 });
      expect(late.subarray(0, 50)).toEqual(soundtrackOf([loud], { seconds: 1, sampleRate: RATE, offsetMs: 0 }).subarray(50, 100));
    });

    test('glides a partial to its other frequency over the tone: from 110 Hz to 220, half as many cycles again', () => {
      /**
       * How many times a sound crosses zero, twice a cycle.
       *
       * @param samples - The sound.
       * @returns The count.
       */
      const crossingsOf = (samples: Float32Array) =>
        samples.filter((sample, index) => index > 0 && Math.sign(sample) !== Math.sign(samples[index - 1] ?? 0)).length;
      const timing = { seconds: 0.1, sampleRate: 8000, offsetMs: 0 };
      const tone = { ...TONE, partials: [{ hz: 110, level: 1 }] };
      // 11 cycles, then 16.5: 110 Hz on average, then 165.
      expect(crossingsOf(soundtrackOf([{ atMs: 0, tone, gain: 0.5 }], timing))).toBe(22);
      expect(crossingsOf(soundtrackOf([{ atMs: 0, tone: { ...tone, partials: [{ hz: 110, toHz: 220, level: 1 }] }, gain: 0.5 }], timing))).toBe(33);
    });
  });

  describe('wavOf', () => {
    test('writes 16-bit PCM, mono, at the rate given, each sample to full scale', () => {
      const bytes = wavOf(Float32Array.from([0, 1, -1, 2]), 48_000);
      const view = new DataView(bytes.buffer);
      expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('RIFF');
      expect(new TextDecoder().decode(bytes.subarray(8, 16))).toBe('WAVEfmt ');
      expect([view.getUint16(20, true), view.getUint16(22, true), view.getUint32(24, true), view.getUint16(34, true)]).toEqual([1, 1, 48_000, 16]);
      expect(view.getUint32(40, true)).toBe(8);
      expect([0, 1, 2, 3].map(index => view.getInt16(44 + index * 2, true))).toEqual([0, 32_767, -32_767, 32_767]);
      expect(bytes).toHaveLength(44 + 8);
    });
  });
});
