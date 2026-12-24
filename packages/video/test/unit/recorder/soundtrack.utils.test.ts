import { describe, expect, test } from 'vitest';
import { MUSIC_GAIN, MUSIC_RAMP_MS, TONE_FLOOR, VOICE_DUCK } from '../../../src/recorder/recorder.constants.ts';
import { aWeightOf, duckOf, envelopeAt, gainOf, levelOf, musicOf, soundtrackOf, wavOf } from '../../../src/recorder/soundtrack.utils.ts';
import type { Tone } from '../../../src/recorder/videoPage.types.ts';

/** Few samples a second, so a soundtrack is short to check. */
const RATE = 1000;

/** A tone of one partial: 100 Hz, rising over 10 ms, dying away over 90. */
const TONE: Tone = { partials: [{ hz: 100, level: 1 }], attackMs: 10, releaseMs: 90 };

/** No sentence said. */
const NONE_SAID = new Map<string, Float32Array>();

/** A sentence, as said: 200 ms of a steady hum at half scale, 50 Hz. */
const HELLO = Float32Array.from({ length: 200 }, (_, index) => 0.5 * Math.sin((2 * Math.PI * 50 * index) / RATE));

/**
 * The loudest a stretch of samples is.
 *
 * @param samples - The samples.
 * @returns Its peak.
 */
const peakOf = (samples: Float32Array): number => Math.max(0, ...samples.map(Math.abs));

/**
 * How loud the tone is heard at a gain: the loudness a cue asks for it to be played at that gain.
 *
 * @param gain - The gain.
 * @returns Its loudness, dB.
 */
const loudnessAt = (gain: number): number => 20 * Math.log10(gain / gainOf(TONE, 0));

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
      const samples = soundtrackOf([{ atMs: 300, tone: TONE, loudness: loudnessAt(0.5) }], NONE_SAID, { seconds: 1, sampleRate: RATE, offsetMs: -100 }).samples;
      expect(samples).toHaveLength(RATE);
      expect(peakOf(samples.subarray(0, 200))).toBe(0);
      expect(peakOf(samples.subarray(200, 300))).toBeGreaterThan(0.3);
      expect(peakOf(samples.subarray(300))).toBe(0);
    });

    test('sums sounds that meet, keeping them within full scale, and leaves out what falls past its end or before its start', () => {
      const loud = { atMs: 0, tone: TONE, loudness: loudnessAt(1) };
      const samples = soundtrackOf([loud, loud, loud, { ...loud, atMs: 950 }, { ...loud, atMs: 2000 }], NONE_SAID, {
        seconds: 1,
        sampleRate: RATE,
        offsetMs: 0,
      }).samples;
      expect(peakOf(samples)).toBeLessThan(1);
      expect(peakOf(samples.subarray(0, 100))).toBeGreaterThan(peakOf(soundtrackOf([loud], NONE_SAID, { seconds: 1, sampleRate: RATE, offsetMs: 0 }).samples));
      expect(peakOf(samples.subarray(950))).toBeGreaterThan(0);
      // Started 50 ms before it: heard from 50 ms in, never from its start.
      const late = soundtrackOf([loud], NONE_SAID, { seconds: 1, sampleRate: RATE, offsetMs: -50 }).samples;
      expect(late.subarray(0, 50)).toEqual(soundtrackOf([loud], NONE_SAID, { seconds: 1, sampleRate: RATE, offsetMs: 0 }).samples.subarray(50, 100));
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
      expect(crossingsOf(soundtrackOf([{ atMs: 0, tone, loudness: -6 }], NONE_SAID, timing).samples)).toBe(22);
      expect(
        crossingsOf(soundtrackOf([{ atMs: 0, tone: { ...tone, partials: [{ hz: 110, toHz: 220, level: 1 }] }, loudness: -6 }], NONE_SAID, timing).samples),
      ).toBe(33);
    });

    test('says a sentence from its time, as loud as asked on average, and leaves the music at the level asked under it', () => {
      const said = new Map([['Hello', HELLO]]);
      const cues = [
        { atMs: 0, music: 0.5 },
        { atMs: 300, says: 'Hello', loudness: -20 },
      ];
      const { samples, music } = soundtrackOf(cues, said, { seconds: 1, sampleRate: RATE, offsetMs: -100 });
      expect(peakOf(samples.subarray(0, 200))).toBe(0);
      expect(levelOf(samples.subarray(200, 400))).toBeCloseTo(-20, 1);
      expect(peakOf(samples.subarray(400))).toBe(0);
      expect(new Set(music)).toEqual(new Set([0.5]));
    });

    test('lowers every tone under a sentence by the duck, and leaves one clear of it as loud as ever', () => {
      const said = new Map([['Hello', HELLO]]);
      const timing = { seconds: 2, sampleRate: RATE, offsetMs: 0 };
      // A quiet sentence, so the tone under it is heard apart from it.
      const sentence = { atMs: 500, says: 'Hello', loudness: -200 };
      const under = { atMs: 550, tone: TONE, loudness: -6 };
      const clear = { atMs: 1500, tone: TONE, loudness: -6 };
      const alone = peakOf(soundtrackOf([under], NONE_SAID, timing).samples);
      const { samples } = soundtrackOf([sentence, under, clear], said, timing);
      expect(peakOf(samples.subarray(550, 650))).toBeCloseTo(Math.tanh(Math.atanh(alone) * VOICE_DUCK.gain), 2);
      expect(peakOf(samples.subarray(1500, 1600))).toBeCloseTo(alone, 5);
    });

    test('says which sentence it was given no clip for', () => {
      expect(() => soundtrackOf([{ atMs: 0, says: 'Unsaid', loudness: -20 }], NONE_SAID, { seconds: 1, sampleRate: RATE, offsetMs: 0 })).toThrow(
        'no clip said for "Unsaid"',
      );
    });
  });

  describe('musicOf', () => {
    const timing = { sampleRate: RATE, offsetMs: 0 };
    const ramp = (MUSIC_RAMP_MS / 1000) * RATE;

    test('holds the music at the level a page asks from the start, and goes to the next over its ramp from its time, held there', () => {
      const levels = musicOf(
        [
          { atMs: 4000, music: 0.2 },
          { atMs: 0, music: 0.5 },
        ],
        8000,
        timing,
      );
      expect([levels[0], levels[3999]]).toEqual([0.5, 0.5]);
      expect(levels[4000 + ramp / 2]).toBeCloseTo(0.35, 5);
      expect([levels[4000 + ramp], levels[7999]]).toEqual([0.2, 0.2].map(Math.fround));
    });

    test('goes on from where it had got to when the next level is asked before it got there', () => {
      const levels = musicOf(
        [
          { atMs: 0, music: 1 },
          { atMs: 1000, music: 0 },
          { atMs: 1000 + ramp / 2, music: 1 },
        ],
        4000,
        timing,
      );
      expect(levels[1000 + ramp / 2]).toBeCloseTo(levels[1000 + ramp / 2 - 1] ?? 0, 2);
      expect(levels.at(-1)).toBe(1);
    });

    test('keeps the music at its usual level under a page that asks for none, whatever it says or plays', () => {
      const levels = musicOf([{ atMs: 0, says: 'Hello', loudness: -20 }], 1000, timing);
      expect(new Set(levels)).toEqual(new Set([Math.fround(MUSIC_GAIN)]));
    });
  });

  describe('duckOf', () => {
    test('lowers a span to the duck, over its ramp before and after, the lower where two meet', () => {
      const ramp = (VOICE_DUCK.rampMs / 1000) * RATE;
      const shares = duckOf([{ from: 400, to: 500 }], 1000, RATE);
      expect(shares[400 - ramp - 1]).toBe(1);
      expect(shares[400 - ramp / 2]).toBeCloseTo(1 - (1 - VOICE_DUCK.gain) / 2, 5);
      expect([shares[400], shares[450], shares[499]]).toEqual([VOICE_DUCK.gain, VOICE_DUCK.gain, VOICE_DUCK.gain].map(Math.fround));
      expect(shares[500 + ramp / 2]).toBeCloseTo(1 - (1 - VOICE_DUCK.gain) / 2, 5);
      expect(shares[500 + ramp]).toBe(1);
      // Two sentences closer than their ramps: lowered all the way between them.
      const twice = duckOf(
        [
          { from: 100, to: 200 },
          { from: 300, to: 400 },
        ],
        1000,
        RATE,
      );
      expect(twice[250]).toBeCloseTo(VOICE_DUCK.gain, 5);
    });
  });

  describe('levelOf', () => {
    test('hears a sine at full scale at 0 dB, one at a tenth 20 dB under, silence as nothing', () => {
      const sine = (level: number) => Float32Array.from({ length: RATE }, (_, index) => level * Math.sin((2 * Math.PI * 100 * index) / RATE));
      expect(levelOf(sine(1))).toBeCloseTo(0, 5);
      expect(levelOf(sine(0.1))).toBeCloseTo(-20, 5);
      expect(levelOf(new Float32Array(10))).toBe(-Infinity);
    });
  });

  describe('aWeightOf', () => {
    test('hears a sine as a sound meter does: 1 kHz at its level, 100 Hz 19 dB under, 3 kHz a little over, 10 kHz 2.5 dB under', () => {
      const decibels = (frequency: number) => 20 * Math.log10(aWeightOf(frequency));
      expect(decibels(1000)).toBeCloseTo(0, 1);
      expect(decibels(100)).toBeCloseTo(-19.1, 1);
      expect(decibels(3150)).toBeCloseTo(1.2, 1);
      expect(decibels(10_000)).toBeCloseTo(-2.5, 1);
    });
  });

  describe('gainOf', () => {
    test('plays a tone as loud as asked, whatever its notes: a low one louder than a high one, partials together as their powers add', () => {
      const sine = (frequency: number): Tone => ({ ...TONE, partials: [{ hz: frequency, level: 1 }] });
      expect(gainOf(sine(1000), 0)).toBeCloseTo(1, 2);
      expect(gainOf(sine(1000), -20)).toBeCloseTo(0.1, 3);
      expect(gainOf(sine(100), -20)).toBeCloseTo(0.1 * 10 ** (19.1 / 20), 2);
      // Two partials heard alike are each 3 dB under the one: their powers add.
      expect(
        gainOf(
          {
            ...TONE,
            partials: [
              { hz: 1000, level: 1 },
              { hz: 1000.5, level: 1 },
            ],
          },
          0,
        ),
      ).toBeCloseTo(Math.SQRT1_2, 2);
      // A gliding one is heard at its middle: 50 Hz to 150 as 100 Hz.
      expect(gainOf({ ...TONE, partials: [{ hz: 50, toHz: 150, level: 1 }] }, -20)).toBeCloseTo(gainOf(sine(100), -20));
      expect(gainOf({ ...TONE, partials: [] }, 0)).toBe(0);
    });

    test('makes a soundtrack whose low and high notes asked alike are heard alike: the low one played louder by as much as the ear hears it quieter', () => {
      // Held long enough for a cycle of the low note at its loudest.
      const timing = { seconds: 0.15, sampleRate: 48_000, offsetMs: 0 };
      const peak = (frequency: number) =>
        peakOf(soundtrackOf([{ atMs: 0, tone: { ...TONE, holdMs: 50, partials: [{ hz: frequency, level: 1 }] }, loudness: -40 }], NONE_SAID, timing).samples);
      expect(peak(1000)).toBeCloseTo(0.01, 3);
      expect(20 * Math.log10(peak(100) / peak(1000))).toBeCloseTo(19.1, 0);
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
