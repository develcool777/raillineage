import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { fileIn } from '../recorder/recorder.utils.ts';
import { RESAMPLE_TAPS, SENTENCES_ASKED, VOICE } from './voice.constants.ts';
import type { Saying } from './voice.types.ts';

/**
 * The name a sentence said is kept by: its text and the voice that says it, hashed, so a sentence
 * changed, or the voice, is said again, and one asked again is not.
 *
 * @param text - The sentence.
 * @returns The name, without its extension.
 */
export const clipNameOf = (text: string): string =>
  createHash('sha256')
    .update(JSON.stringify({ ...VOICE, text }))
    .digest('hex')
    .slice(0, 16);

/**
 * The normalised sinc, sin(πx) / πx, 1 at 0.
 *
 * @param x - Where.
 * @returns Its value.
 */
const sincOf = (x: number): number => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));

/**
 * Samples at another rate: each read from those around it through a windowed sinc (Lanczos), cut at
 * the slower rate's highest frequency, so a sound keeps its pitch and its level, and gains no echo
 * above what it had.
 *
 * @param samples - The samples.
 * @param from - Their rate, samples a second.
 * @param to - The rate wanted.
 * @returns The samples at it, as long a time.
 */
export const resampledOf = (samples: Float32Array, from: number, to: number): Float32Array => {
  if (from === to) return samples;
  const cut = Math.min(1, to / from);
  const reach = RESAMPLE_TAPS / cut;
  const out = new Float32Array(Math.round((samples.length * to) / from));
  for (const index of out.keys()) {
    const position = (index * from) / to;
    let sum = 0;
    for (let near = Math.max(0, Math.ceil(position - reach)); near <= Math.min(samples.length - 1, Math.floor(position + reach)); near++) {
      const apart = position - near;
      sum += (samples[near] ?? 0) * cut * sincOf(cut * apart) * sincOf(apart / reach);
    }
    out[index] = sum;
  }
  return out;
};

/**
 * What `pnpm video:say` is asked: its words, the sentence; `--out`, the file, `videos/say.wav` for none.
 *
 * @param args - The arguments after the command.
 * @param cwd - The folder the command was run in.
 * @returns The sentence and its file.
 * @throws {Error} For no sentence.
 */
export const sayingOf = (args: string[], cwd: string): Saying => {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { out: { type: 'string' } } });
  const text = positionals.join(' ').trim();
  if (text === '') throw new Error('say a sentence');
  return { text, out: fileIn(values.out, 'say.wav', cwd) };
};

/**
 * The sentences a request asks the length of, checked: each is said by the model, so nothing else
 * reaches it.
 *
 * @param body - The request's body: `{ sentences: [...] }`.
 * @returns The sentences, each once.
 * @throws {Error} Saying what is wrong, for anything else.
 */
export const sentencesOf = (body: unknown): string[] => {
  const given = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).sentences : undefined;
  if (!Array.isArray(given) || given.length > SENTENCES_ASKED.most) throw new TypeError(`say up to ${SENTENCES_ASKED.most} sentences`);
  const sentences = given.map(sentence => {
    if (typeof sentence !== 'string' || sentence.trim() === '' || sentence.length > SENTENCES_ASKED.longest)
      throw new TypeError(`each sentence is words, up to ${SENTENCES_ASKED.longest} characters`);
    return sentence;
  });
  return [...new Set(sentences)];
};
