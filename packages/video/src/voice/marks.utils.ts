/**
 * A sentence's names marked by their sounds, as Kokoro writes them, and read back for the voice: taking
 * nothing of Node's, so the video page marks its narration with them too (`marks.constants.ts` is the
 * same for the mark).
 */
import { SOUNDS_MARK } from './marks.constants.ts';
import type { SpokenPiece } from './voice.types.ts';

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
