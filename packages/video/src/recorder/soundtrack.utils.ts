import { A_WEIGHTING, TONE_FLOOR } from './recorder.constants.ts';
import type { SoundCue, Tone } from './videoPage.types.ts';

/**
 * How long a tone sounds, seconds: its rise, its hold and its dying away.
 *
 * @param tone - The tone.
 * @returns The seconds.
 */
const lengthOf = (tone: Tone): number => (tone.attackMs + (tone.holdMs ?? 0) + tone.releaseMs) / 1000;

/**
 * How loud a tone is a time into it, 0 to 1: rising straight over its attack, held at full over its
 * hold, then dying away as a struck thing does, by the same share each moment, to `TONE_FLOOR` at its end.
 *
 * @param tone - The tone.
 * @param seconds - How far into it.
 * @returns Its level.
 */
export const envelopeAt = (tone: Tone, seconds: number): number => {
  const attack = tone.attackMs / 1000;
  if (seconds < attack) return seconds / attack;
  const held = attack + (tone.holdMs ?? 0) / 1000;
  if (seconds < held) return 1;
  return TONE_FLOOR ** ((seconds - held) / (tone.releaseMs / 1000));
};

/**
 * Adds a tone into a soundtrack, from a sample on: its partials, each a sine that glides if it says so,
 * summed under its envelope at a gain. What would fall before the soundtrack's start or past its end is
 * left out: a tone started before it is heard from as far in as it has got.
 *
 * @param into - The soundtrack's samples.
 * @param from - The sample it starts at: before the first, for one started before the soundtrack.
 * @param tone - The tone.
 * @param gain - How loud, 0 to 1.
 * @param sampleRate - Samples a second.
 */
const addTone = (into: Float32Array, from: number, tone: Tone, gain: number, sampleRate: number): void => {
  const length = Math.min(Math.round(lengthOf(tone) * sampleRate), into.length - from);
  const phases = tone.partials.map(() => 0);
  for (let sample = 0; sample < length; sample++) {
    const seconds = sample / sampleRate;
    const share = seconds / lengthOf(tone);
    let sum = 0;
    for (const [index, partial] of tone.partials.entries()) {
      const frequency = partial.hz + ((partial.toHz ?? partial.hz) - partial.hz) * share;
      phases[index] = ((phases[index] ?? 0) + (2 * Math.PI * frequency) / sampleRate) % (2 * Math.PI);
      sum += partial.level * Math.sin(phases[index] ?? 0);
    }
    const place = from + sample;
    if (place >= 0) into[place] = (into[place] ?? 0) + gain * envelopeAt(tone, seconds) * sum;
  }
};

/**
 * How loud the ear hears a sine at a frequency, as a share of one at 1 kHz at the same level: the
 * A-weighting (`A_WEIGHTING`), a low note's well under, the ear's most sensitive, around 3 kHz, a
 * little over.
 *
 * @param frequency - The frequency, Hz.
 * @returns The share: 1 at 1 kHz.
 */
export const aWeightOf = (frequency: number): number => {
  const { lowHz, lowMidHz, highMidHz, highHz, atKilohertz } = A_WEIGHTING;
  const squared = frequency ** 2;
  const curve =
    (highHz ** 2 * squared ** 2) / ((squared + lowHz ** 2) * Math.sqrt((squared + lowMidHz ** 2) * (squared + highMidHz ** 2)) * (squared + highHz ** 2));
  return curve * atKilohertz;
};

/**
 * The gain a tone is heard at as loud as asked, at its loudest: its partials as the ear hears each
 * (`aWeightOf`, a gliding one at its middle), together as their powers add, the gain that brings that to
 * the loudness. A tone of no partial is silent.
 *
 * @param tone - The tone.
 * @param loudness - How loud, dB, A-weighted, against a sine at 1 kHz at full scale (`SoundCue.loudness`).
 * @returns The gain.
 */
export const gainOf = (tone: Tone, loudness: number): number => {
  const heard = Math.hypot(...tone.partials.map(partial => partial.level * aWeightOf((partial.hz + (partial.toHz ?? partial.hz)) / 2)));
  return heard > 0 ? 10 ** (loudness / 20) / heard : 0;
};

/**
 * A page's sounds made into one soundtrack, as long as its video: each cue's tone, as loud as it asks
 * (`gainOf`), from its time moved by an offset (a page's time and its video's differ by the frame the
 * recorder moves its clock before it takes the first), summed, and kept within full scale by a soft limit that leaves quiet
 * sound as it is and rounds loud peaks off rather than clipping them.
 *
 * @param cues - The page's sounds.
 * @param timing - The video's length, seconds; its samples a second; and the offset to its time, ms.
 * @param timing.seconds - The video's length.
 * @param timing.sampleRate - Samples a second.
 * @param timing.offsetMs - Added to each cue's time.
 * @returns Its samples, mono, -1 to 1.
 */
export const soundtrackOf = (cues: SoundCue[], { seconds, sampleRate, offsetMs }: { seconds: number; sampleRate: number; offsetMs: number }): Float32Array => {
  const samples = new Float32Array(Math.round(seconds * sampleRate));
  for (const cue of cues) {
    const from = Math.round(((cue.atMs + offsetMs) / 1000) * sampleRate);
    if (from < samples.length) addTone(samples, from, cue.tone, gainOf(cue.tone, cue.loudness), sampleRate);
  }
  return samples.map(sample => Math.tanh(sample));
};

/**
 * A soundtrack as a WAV file: 16-bit PCM, mono, as ffmpeg and every player read it.
 *
 * @param samples - Its samples, -1 to 1.
 * @param sampleRate - Samples a second.
 * @returns The file's bytes.
 */
export const wavOf = (samples: Float32Array, sampleRate: number): Uint8Array => {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const text = (offset: number, said: string) => {
    for (const [index, byte] of new TextEncoder().encode(said).entries()) view.setUint8(offset + index, byte);
  };
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  // PCM, one channel, the rate, bytes a second, bytes a sample, bits a sample.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (const [index, sample] of samples.entries()) view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 0x7f_ff), true);
  return bytes;
};
