import type { MusicCue, SoundCue, Tone } from '@raillineage/core/videoPage.types';
import { A_WEIGHTING, MUSIC_GAIN, MUSIC_RAMP_MS, TONE_FLOOR, VOICE_DUCK } from './soundtrack.constants.ts';
import type { SoundtrackStretch } from './soundtrack.types.ts';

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
 * Adds a tone into a stretch of a soundtrack, from a sample on: its partials, each a sine that glides
 * evenly to its other frequency over the tone if it says so, summed under its envelope at a gain. Each
 * sample is worked out where it falls, its phase as far round as the partial has gone since the tone
 * started (2π times the time, times its frequency on average till then), never from the sample before,
 * so a stretch that starts or ends in the tone has what the whole would have there. What falls before the
 * stretch or past it is left out: a tone started before it is heard from as far in as it has got.
 *
 * @param into - The stretch's samples.
 * @param from - The sample it starts at, counted from the stretch's first: before it, for one started before.
 * @param tone - The tone.
 * @param gain - How loud, 0 to 1.
 * @param sampleRate - Samples a second.
 */
const addTone = (into: Float32Array, from: number, tone: Tone, gain: number, sampleRate: number): void => {
  const seconds = lengthOf(tone);
  const length = Math.min(Math.round(seconds * sampleRate), into.length - from);
  // How fast each partial's frequency on average rises with time into the tone: half as fast as its own, gliding evenly.
  const rises = tone.partials.map(partial => ((partial.toHz ?? partial.hz) - partial.hz) / (2 * seconds));
  for (let sample = Math.max(0, -from); sample < length; sample++) {
    const time = sample / sampleRate;
    let sum = 0;
    for (const [index, partial] of tone.partials.entries()) sum += partial.level * Math.sin(2 * Math.PI * time * (partial.hz + (rises[index] ?? 0) * time));
    const place = from + sample;
    into[place] = (into[place] ?? 0) + gain * envelopeAt(tone, time) * sum;
  }
};

/**
 * Adds a sentence said into a stretch of a soundtrack, from a sample on, at a gain: what falls before the
 * stretch or past it left out.
 *
 * @param into - The stretch's samples.
 * @param from - The sample it starts at, counted from the stretch's first: before it, for one started before.
 * @param clip - The sentence's samples.
 * @param gain - How loud, as a share of the clip.
 */
const addClip = (into: Float32Array, from: number, clip: Float32Array, gain: number): void => {
  for (let index = Math.max(0, -from); index < Math.min(clip.length, into.length - from); index++) {
    into[from + index] = (into[from + index] ?? 0) + gain * (clip[index] ?? 0);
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
 * How loud a sentence said is on average, dB, against a sine at full scale (0 dB): its power over its
 * whole length. Silence is heard as nothing: -Infinity.
 *
 * @param clip - The sentence's samples.
 * @returns Its level.
 */
export const levelOf = (clip: Float32Array): number => {
  const power = clip.reduce((sum, sample) => sum + sample ** 2, 0) / Math.max(1, clip.length);
  return 10 * Math.log10(power * 2);
};

/**
 * How much of the page's tones is heard, sample by sample, over a stretch, while sentences are said: all
 * of it, but for each sentence's span, lowered to `VOICE_DUCK.gain` over its ramp before the words start
 * and back over as long after they end. Sentences closer than the two ramps are one span: what is under
 * them stays down between them, rather than rising for a moment and falling again. Every sentence's span
 * is given, wherever it falls, so a stretch is joined as the whole is.
 *
 * @param spans - Each sentence's first sample and its last, past it, counted from the soundtrack's start.
 * @param stretch - The stretch, and the soundtrack's samples a second.
 * @returns Each of its samples' share, `VOICE_DUCK.gain` to 1.
 */
export const duckOf = (spans: readonly { from: number; to: number }[], stretch: SoundtrackStretch): Float32Array => {
  const ramp = Math.max(1, Math.round((VOICE_DUCK.rampMs / 1000) * stretch.sampleRate));
  const joined: { from: number; to: number }[] = [];
  for (const span of spans.toSorted((one, other) => one.from - other.from)) {
    const last = joined.at(-1);
    if (last && span.from - last.to < 2 * ramp) last.to = Math.max(last.to, span.to);
    else joined.push({ ...span });
  }
  const shares = new Float32Array(Math.max(0, stretch.to - stretch.from)).fill(1);
  for (const { from, to } of joined) {
    for (let sample = Math.max(stretch.from, from - ramp); sample < Math.min(stretch.to, to + ramp); sample++) {
      const down = Math.min(1, (sample - (from - ramp)) / ramp, (to + ramp - sample) / ramp);
      shares[sample - stretch.from] = Math.min(shares[sample - stretch.from] ?? 1, 1 - down * (1 - VOICE_DUCK.gain));
    }
  }
  return shares;
};

/**
 * How much of the music's own level is heard, sample by sample, as the page asks (`MusicCue`): from
 * the start at the first level it asks for, each next reached over `MUSIC_RAMP_MS` from its time and
 * held until another; `MUSIC_GAIN` throughout for a page that asks for none.
 *
 * @param cues - The page's sounds, its music's levels among them.
 * @param length - The soundtrack's samples.
 * @param sampleRate - Its samples a second.
 * @returns Each sample's share, 0 to 1.
 */
export const musicOf = (cues: SoundCue[], length: number, sampleRate: number): Float32Array => {
  const asked = cues.filter((cue): cue is MusicCue => 'music' in cue).toSorted((one, other) => one.atMs - other.atMs);
  const sampleOf = (cue: MusicCue) => Math.min(length, Math.max(0, Math.round((cue.atMs / 1000) * sampleRate)));
  const ramp = Math.max(1, Math.round((MUSIC_RAMP_MS / 1000) * sampleRate));
  let level = asked[0]?.music ?? MUSIC_GAIN;
  const shares = new Float32Array(length).fill(level);
  for (const [index, cue] of asked.entries()) {
    const from = sampleOf(cue);
    const next = asked[index + 1];
    const to = next ? sampleOf(next) : length;
    for (let sample = from; sample < to; sample++) shares[sample] = level + (cue.music - level) * Math.min(1, (sample - from) / ramp);
    level = shares[to - 1] ?? level;
  }
  return shares;
};

/**
 * A stretch of the soundtrack a page's sounds make, its video's (frame n of it the page at n / fps), each
 * sound from its time: each tone as loud as it asks (`gainOf`), lowered under the sentences said (`duckOf`),
 * and each sentence, its clip at the gain that brings it to its loudness (`levelOf`); summed, and kept
 * within full scale by a soft limit that leaves quiet sound as it is and rounds loud peaks off rather than
 * clipping them. Each sample is the same whatever stretch it is made in, so the recorder's soundtrack,
 * made whole, and the setup page's, made a stretch at a time as it plays, are one. The music it is laid
 * over is the recorder's (`musicOf`).
 *
 * @param cues - The page's sounds.
 * @param clips - Each sentence said, by its words, at the soundtrack's rate.
 * @param stretch - The stretch, by its samples, and the soundtrack's samples a second.
 * @returns Its samples, mono, -1 to 1.
 * @throws {Error} For a sentence with no clip.
 */
export const soundtrackOf = (cues: readonly SoundCue[], clips: ReadonlyMap<string, Float32Array>, stretch: SoundtrackStretch): Float32Array<ArrayBuffer> => {
  const { from, to, sampleRate } = stretch;
  const tones = new Float32Array(Math.max(0, to - from));
  const voice = new Float32Array(tones.length);
  const spans: { from: number; to: number }[] = [];
  for (const cue of cues) {
    if ('music' in cue) continue;
    const start = Math.round((cue.atMs / 1000) * sampleRate);
    if ('tone' in cue) {
      addTone(tones, start - from, cue.tone, gainOf(cue.tone, cue.loudness), sampleRate);
      continue;
    }
    const clip = clips.get(cue.says);
    if (!clip) throw new Error(`no clip said for "${cue.says}"`);
    spans.push({ from: start, to: start + clip.length });
    // Only a sentence said in the stretch is measured for its gain: every other is a span to duck under.
    if (start < to && start + clip.length > from) addClip(voice, start - from, clip, 10 ** ((cue.loudness - levelOf(clip)) / 20));
  }
  const duck = duckOf(spans, stretch);
  return tones.map((tone, index) => Math.tanh(tone * (duck[index] ?? 1) + (voice[index] ?? 0)));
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
