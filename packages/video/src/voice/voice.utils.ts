import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { fileIn } from '../recorder/recorder.utils.ts';
import { RESAMPLE_TAPS, SENTENCES_ASKED, SOUNDS_MARK, VOICE } from './voice.constants.ts';
import type { Saying, SpokenPiece } from './voice.types.ts';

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

/**
 * A sentence with each name a city gives the sounds of marked with them (`SOUNDS_MARK`), for the voice
 * to say as given: each whole name, the longest first where one holds another, wherever it stands
 * between other words or punctuation.
 *
 * @param text - The sentence.
 * @param sounds - Each name's sounds, in the voice's phonemes, by the name as written.
 * @returns The sentence, marked; as it was where it names none.
 */
export const markedOf = (text: string, sounds: Readonly<Record<string, string>>): string => {
  const names = Object.keys(sounds).toSorted((one, other) => other.length - one.length);
  if (names.length === 0) return text;
  const name = new RegExp(String.raw`(?<!\p{L})(?:` + names.map(each => RegExp.escape(each)).join('|') + String.raw`)(?!\p{L})`, 'gu');
  return text.replaceAll(name, found => `[${found}](/${sounds[found] ?? ''}/)`);
};

/**
 * A sentence in its stretches: the words between the names it gives the sounds of (`SOUNDS_MARK`), each
 * with its spaces, and each such name with its sounds.
 *
 * @param text - The sentence, maybe marked.
 * @returns Its stretches, in order.
 */
export const piecesOf = (text: string): SpokenPiece[] => {
  const pieces: SpokenPiece[] = [];
  let from = 0;
  for (const mark of text.matchAll(SOUNDS_MARK)) {
    if (mark.index > from) pieces.push({ text: text.slice(from, mark.index), phonemes: null });
    pieces.push({ text: mark[1] ?? '', phonemes: mark[2] ?? '' });
    from = mark.index + mark[0].length;
  }
  if (from < text.length) pieces.push({ text: text.slice(from), phonemes: null });
  return pieces;
};

/**
 * What the voice says for a sentence, in its phonemes: its words as it reads English (`phonemize`, the
 * voice's own), the spaces round them kept, which it leaves out, and each name it is given as given.
 *
 * @param pieces - The sentence's stretches (`piecesOf`).
 * @param phonemize - How the voice reads words.
 * @returns The phonemes.
 */
export const phonemesOf = async (pieces: readonly SpokenPiece[], phonemize: (words: string) => Promise<string>): Promise<string> => {
  const said = await Promise.all(
    pieces.map(async ({ text, phonemes }) => {
      if (phonemes !== null) return phonemes;
      if (text.trim() === '') return text;
      const before = /^\s/u.test(text) ? ' ' : '';
      const after = /\s$/u.test(text) ? ' ' : '';
      return `${before}${await phonemize(text)}${after}`;
    }),
  );
  return said.join('');
};

/**
 * The sounds a sentence's given names use that the voice has none for, each once: the voice would leave
 * them out, unsaid.
 *
 * @param pieces - The sentence's stretches (`piecesOf`).
 * @param known - The voice's sounds.
 * @returns The sounds it has not, in the order they come.
 */
export const unknownSoundsOf = (pieces: readonly SpokenPiece[], known: ReadonlySet<string>): string[] => {
  const unknown = new Set<string>();
  // A sound at a time, as the voice reads them: by code point.
  for (const { phonemes } of pieces) for (const sound of phonemes ?? '') if (sound !== ' ' && !known.has(sound)) unknown.add(sound);
  return [...unknown];
};
