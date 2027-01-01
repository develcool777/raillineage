import type { Tone } from '@raillineage/core/videoPage.types';
import { describe, expect, test } from 'vitest';
import { MUSIC_GAIN, MUSIC_RAMP_MS, TONE_FLOOR, VOICE_DUCK } from '~/node/recorder/soundtrack.constants';
import type { SoundtrackStretch } from '~/node/recorder/soundtrack.types';
import { aWeightOf, duckOf, envelopeAt, gainOf, levelOf, musicOf, soundtrackOf, wavOf } from '~/node/recorder/soundtrack.utils';

/** Few samples a second, so a soundtrack is short to check. */
const RATE = 1000;

/**
 * A whole soundtrack, as the recorder makes it: from its start to its end.
 *
 * @param seconds - How long its video is.
 * @param sampleRate - Its samples a second.
 * @returns The stretch.
 */
const whole = (seconds: number, sampleRate = RATE): SoundtrackStretch => ({ from: 0, to: Math.round(seconds * sampleRate), sampleRate });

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
 * How far apart two runs of samples are at most.
 *
 * @param samples - The one.
 * @param others - The other, as long.
 * @returns The largest difference between two samples at the same place.
 */
const mostApart = (samples: Float32Array, others: Float32Array): number =>
  Math.max(0, ...samples.map((sample, index) => Math.abs(sample - (others[index] ?? 0))));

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
    test('is as long as the stretch asked, silent but where a sound is, from its time', () => {
      const samples = soundtrackOf([{ atMs: 200, tone: TONE, loudness: loudnessAt(0.5) }], NONE_SAID, whole(1));
      expect(samples).toHaveLength(RATE);
      expect(peakOf(samples.subarray(0, 200))).toBe(0);
      expect(peakOf(samples.subarray(200, 300))).toBeGreaterThan(0.3);
      expect(peakOf(samples.subarray(300))).toBe(0);
    });

    test('sums sounds that meet, keeping them within full scale, and leaves out what falls past its end or before its start', () => {
      const loud = { atMs: 0, tone: TONE, loudness: loudnessAt(1) };
      const timing = whole(1);
      const samples = soundtrackOf([loud, loud, loud, { ...loud, atMs: 950 }, { ...loud, atMs: 2000 }], NONE_SAID, timing);
      expect(peakOf(samples)).toBeLessThan(1);
      expect(peakOf(samples.subarray(0, 100))).toBeGreaterThan(peakOf(soundtrackOf([loud], NONE_SAID, timing)));
      expect(peakOf(samples.subarray(950))).toBeGreaterThan(0);
      // Started 50 ms before it: heard from 50 ms in, never from its start.
      const early = soundtrackOf([{ ...loud, atMs: -50 }], NONE_SAID, timing);
      expect(early.subarray(0, 50)).toEqual(soundtrackOf([loud], NONE_SAID, timing).subarray(50, 100));
    });

    test('starts each tone from naught on its first sample, a sine rising as its envelope does, each sample where its time puts it', () => {
      const samples = soundtrackOf([{ atMs: 200, tone: TONE, loudness: loudnessAt(0.5) }], NONE_SAID, whole(1));
      expect(samples[200]).toBe(0);
      // 1 ms in: a tenth of the way round 100 Hz's cycle, and a tenth of the way up its attack.
      expect(samples[201]).toBeCloseTo(Math.tanh(0.5 * envelopeAt(TONE, 0.001) * Math.sin(2 * Math.PI * 100 * 0.001)), 6);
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
      const timing = whole(0.1, 8000);
      const tone = { ...TONE, partials: [{ hz: 110, level: 1 }] };
      // 11 cycles, then 16.5: 110 Hz on average, then 165.
      expect(crossingsOf(soundtrackOf([{ atMs: 0, tone, loudness: -6 }], NONE_SAID, timing))).toBe(22);
      expect(crossingsOf(soundtrackOf([{ atMs: 0, tone: { ...tone, partials: [{ hz: 110, toHz: 220, level: 1 }] }, loudness: -6 }], NONE_SAID, timing))).toBe(
        33,
      );
    });

    test('says a sentence from its time, as loud as asked on average, and leaves the music at the level asked under it', () => {
      const said = new Map([['Hello', HELLO]]);
      const cues = [
        { atMs: 0, music: 0.5 },
        { atMs: 200, says: 'Hello', loudness: -20 },
      ];
      const samples = soundtrackOf(cues, said, whole(1));
      expect(peakOf(samples.subarray(0, 200))).toBe(0);
      expect(levelOf(samples.subarray(200, 400))).toBeCloseTo(-20, 1);
      expect(peakOf(samples.subarray(400))).toBe(0);
      expect(new Set(musicOf(cues, RATE, RATE))).toEqual(new Set([0.5]));
    });

    test('lays each sentence in from its time as it was said, at the gain that brings it to its loudness, and two said over each other summed', () => {
      const again = Float32Array.from({ length: 150 }, (_, index) => 0.25 * Math.cos((2 * Math.PI * 30 * index) / RATE));
      const said = new Map([
        ['Hello', HELLO],
        ['Again', again],
      ]);
      const cues = [
        { atMs: 100, says: 'Hello', loudness: -20 },
        { atMs: 250, says: 'Again', loudness: -26 },
      ];
      const helloGain = 10 ** ((-20 - levelOf(HELLO)) / 20);
      const againGain = 10 ** ((-26 - levelOf(again)) / 20);
      const laid = Float32Array.from({ length: RATE }, (_, index) => Math.tanh((HELLO[index - 100] ?? 0) * helloGain + (again[index - 250] ?? 0) * againGain));
      expect(mostApart(soundtrackOf(cues, said, whole(1)), laid)).toBeLessThan(1e-6);
    });

    test('lowers every tone under a sentence by the duck, and leaves one clear of it as loud as ever', () => {
      const said = new Map([['Hello', HELLO]]);
      const timing = whole(2);
      // A quiet sentence, so the tone under it is heard apart from it.
      const sentence = { atMs: 500, says: 'Hello', loudness: -200 };
      const under = { atMs: 550, tone: TONE, loudness: -6 };
      const clear = { atMs: 1500, tone: TONE, loudness: -6 };
      const alone = peakOf(soundtrackOf([under], NONE_SAID, timing));
      const samples = soundtrackOf([sentence, under, clear], said, timing);
      expect(peakOf(samples.subarray(550, 650))).toBeCloseTo(Math.tanh(Math.atanh(alone) * VOICE_DUCK.gain), 2);
      expect(peakOf(samples.subarray(1500, 1600))).toBeCloseTo(alone, 5);
    });

    test('makes each sample the same whatever stretch it is made in: a soundtrack made a stretch at a time, as the setup page plays it, is the whole', () => {
      const said = new Map([['Hello', HELLO]]);
      const held: Tone = {
        partials: [
          { hz: 90, toHz: 180, level: 1 },
          { hz: 300, level: 0.3 },
        ],
        attackMs: 40,
        holdMs: 300,
        releaseMs: 260,
      };
      const cues = [
        { atMs: 100, tone: TONE, loudness: loudnessAt(0.8) },
        { atMs: 300, tone: held, loudness: -6 },
        { atMs: 520, says: 'Hello', loudness: -12 },
        { atMs: 640, tone: TONE, loudness: -3 },
        { atMs: 0, music: 0.5 },
      ];
      const all = soundtrackOf(cues, said, whole(1));
      // Cut mid-tone, mid-ramp, mid-sentence and on a cue's own sample.
      const cuts = [0, 137, 300, 333, 512, 600, 777, 1000];
      const pieces = cuts.slice(1).map((to, index) => soundtrackOf(cues, said, { from: cuts[index] ?? 0, to, sampleRate: RATE }));
      expect(Float32Array.from(pieces.flatMap(piece => [...piece]))).toEqual(all);
      expect(soundtrackOf(cues, said, { from: 1000, to: 1200, sampleRate: RATE })).toEqual(new Float32Array(200));
    });

    test('says which sentence it was given no clip for', () => {
      expect(() => soundtrackOf([{ atMs: 0, says: 'Unsaid', loudness: -20 }], NONE_SAID, whole(1))).toThrow('no clip said for "Unsaid"');
    });
  });

  describe('musicOf', () => {
    const ramp = (MUSIC_RAMP_MS / 1000) * RATE;

    test('holds the music at the level a page asks from the start, and goes to the next over its ramp from its time, held there', () => {
      const levels = musicOf(
        [
          { atMs: 4000, music: 0.2 },
          { atMs: 0, music: 0.5 },
        ],
        8000,
        RATE,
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
        RATE,
      );
      expect(levels[1000 + ramp / 2]).toBeCloseTo(levels[1000 + ramp / 2 - 1] ?? 0, 2);
      expect(levels.at(-1)).toBe(1);
    });

    test('keeps the music at its usual level under a page that asks for none, whatever it says or plays', () => {
      const levels = musicOf([{ atMs: 0, says: 'Hello', loudness: -20 }], 1000, RATE);
      expect(new Set(levels)).toEqual(new Set([Math.fround(MUSIC_GAIN)]));
    });
  });

  describe('duckOf', () => {
    test('lowers a span to the duck, over its ramp before and after, the lower where two meet', () => {
      const ramp = (VOICE_DUCK.rampMs / 1000) * RATE;
      const shares = duckOf([{ from: 400, to: 500 }], whole(1));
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
        whole(1),
      );
      expect(twice[250]).toBeCloseTo(VOICE_DUCK.gain, 5);
    });

    test('lowers a stretch as the whole is lowered there, its sentences joined as the whole joins them', () => {
      const spans = [
        { from: 100, to: 200 },
        { from: 300, to: 400 },
        { from: 900, to: 950 },
      ];
      expect(duckOf(spans, { from: 220, to: 960, sampleRate: RATE })).toEqual(duckOf(spans, whole(1)).subarray(220, 960));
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
      const timing = whole(0.15, 48_000);
      const peak = (frequency: number) =>
        peakOf(soundtrackOf([{ atMs: 0, tone: { ...TONE, holdMs: 50, partials: [{ hz: frequency, level: 1 }] }, loudness: -40 }], NONE_SAID, timing));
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
