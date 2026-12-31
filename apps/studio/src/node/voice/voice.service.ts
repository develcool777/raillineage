import type { RawAudio } from '@huggingface/transformers';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE_RATE } from '../recorder/soundtrack.constants.ts';
import { phonemesOf, piecesOf, unknownSoundsOf } from './marks.utils.ts';
import { CLIPS_FOLDER, MODEL_FOLDER, VOICE } from './voice.constants.ts';
import type { Speaker } from './voice.types.ts';
import { clipNameOf, resampledOf } from './voice.utils.ts';

/** The voice's model, loaded: its sounds, how it reads words into them, and how it says them. */
type Kokoro = { sounds: ReadonlySet<string>; phonemize: (words: string) => Promise<string>; say: (phonemes: string) => Promise<RawAudio> };

/**
 * The voice's model, loaded: its runtime imported, its files fetched into `MODEL_FOLDER` the first time.
 *
 * @returns The model, and how it reads words, as its own voice does (American English for `af_heart`).
 */
const kokoroOf = async (): Promise<Kokoro> => {
  const [kokoro, transformers] = await Promise.all([import('kokoro-js'), import('@huggingface/transformers')]);
  transformers.env.cacheDir = MODEL_FOLDER;
  const model = await kokoro.KokoroTTS.from_pretrained(VOICE.model, { dtype: VOICE.dtype, device: 'cpu' });
  return {
    sounds: new Set(model.tokenizer.model.vocab),
    phonemize: words => kokoro.phonemize(words, model._validate_voice(VOICE.name)),
    say: async phonemes => {
      // As the model's own `generate` reads them: the sounds' ids, the sentence's ends marked.
      const { input_ids: ids } = model.tokenizer._call(phonemes, { truncation: true });
      if (!(ids instanceof transformers.Tensor)) throw new TypeError('the voice read the sounds into no tensor');
      return model.generate_from_ids(ids, { voice: VOICE.name });
    },
  };
};

/**
 * The videos' voice, Kokoro (`VOICE`), run here on the CPU: its model loaded when the first sentence is
 * asked, and only then, so a video with nothing said never loads it. A sentence is said as the model's
 * own `generate` says it, its words read into the voice's phonemes and said from them, except that a
 * name given by its sounds (`SOUNDS_MARK`) is said as given.
 *
 * @returns What says a sentence in it.
 * @throws {Error} For a name given a sound the voice has not, which it would leave out.
 */
const kokoroSpeaker = (): Speaker => {
  let loaded: Promise<Kokoro> | null = null;
  return async text => {
    loaded ??= kokoroOf();
    const { sounds, phonemize, say } = await loaded;
    const pieces = piecesOf(text);
    const unknown = unknownSoundsOf(pieces, sounds);
    if (unknown.length > 0) throw new Error(`the voice has no sound ${unknown.join(' ')}, given in "${text}"`);
    const said = await say(await phonemesOf(pieces, phonemize));
    return { samples: said.audio, sampleRate: said.sampling_rate };
  };
};

/** How a voice is made: what says its sentences, and where each said is kept. */
type VoiceOptions = { speaker?: Speaker; folder?: string };

/**
 * A sentence said in the videos' voice, at the soundtrack's rate (`SAMPLE_RATE`): said once, then kept
 * (`CLIPS_FOLDER`, by `clipNameOf`), so a video recorded again, or a sentence its page asked for before
 * it is recorded, says it the same, without the model; and one at a time, whoever asks, as the model says
 * one sentence at once.
 */
export class Voice {
  /** What says a sentence not yet kept. */
  private readonly speaker: Speaker;
  /** Where each sentence said is kept. */
  private readonly folder: string;
  /** The last sentence asked said, said or not: the next is said after it. */
  private saying: Promise<void> = Promise.resolve();

  public constructor(options: VoiceOptions = {}) {
    this.speaker = options.speaker ?? kokoroSpeaker();
    this.folder = options.folder ?? CLIPS_FOLDER;
  }

  /**
   * A sentence, said: kept from before, or said now and kept, whole or not at all; given as kept, the
   * same samples each time it is asked, in a buffer of their own.
   *
   * @param text - The sentence.
   * @returns Its samples, mono, -1 to 1, at `SAMPLE_RATE`.
   */
  public async clipOf(text: string): Promise<Float32Array<ArrayBuffer>> {
    const file = join(this.folder, `${clipNameOf(text)}.f32`);
    if (!existsSync(file)) await this.say(text, file);
    const kept = readFileSync(file);
    const clip = new Float32Array(kept.byteLength / Float32Array.BYTES_PER_ELEMENT);
    new Uint8Array(clip.buffer, clip.byteOffset, clip.byteLength).set(kept);
    return clip;
  }

  /**
   * Says a sentence and keeps it, whole or not at all: once every sentence asked before it has been said,
   * and only if it is not kept by then, as another asking for it may have had it said.
   *
   * @param text - The sentence.
   * @param file - Where it is kept.
   * @returns Once it is kept.
   */
  private async say(text: string, file: string): Promise<void> {
    const before = this.saying;
    const { promise, resolve } = Promise.withResolvers<undefined>();
    this.saying = promise;
    try {
      await before;
      if (existsSync(file)) return;
      const speech = await this.speaker(text);
      const clip = resampledOf(speech.samples, speech.sampleRate, SAMPLE_RATE);
      mkdirSync(this.folder, { recursive: true });
      writeFileSync(`${file}.writing`, new Uint8Array(clip.buffer, clip.byteOffset, clip.byteLength));
      renameSync(`${file}.writing`, file);
    } finally {
      // Said or not, the next is said after it: one that could not be said leaves the rest to be said all the same.
      resolve(undefined);
    }
  }

  /**
   * Sentences, said one at a time, as the voice's model says one sentence at once: each kept from
   * before, or said now and kept.
   *
   * @param texts - The sentences.
   * @returns Each sentence's samples, by its words.
   */
  public async clipsOf(texts: readonly string[]): Promise<Map<string, Float32Array>> {
    const clips = new Map<string, Float32Array>();
    for (const text of texts) clips.set(text, await this.clipOf(text));
    return clips;
  }
}
