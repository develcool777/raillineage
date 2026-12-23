import type { RawAudio } from '@huggingface/transformers';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE_RATE } from '../recorder/recorder.constants.ts';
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
 * (`CLIPS_FOLDER`, by `clipNameOf`), so a video recorded again, or a sentence asked how long it is
 * before it is recorded, says it the same, without the model.
 */
export class Voice {
  /** What says a sentence not yet kept. */
  private readonly speaker: Speaker;
  /** Where each sentence said is kept. */
  private readonly folder: string;

  public constructor(options: VoiceOptions = {}) {
    this.speaker = options.speaker ?? kokoroSpeaker();
    this.folder = options.folder ?? CLIPS_FOLDER;
  }

  /**
   * A sentence, said: kept from before, or said now and kept, whole or not at all.
   *
   * @param text - The sentence.
   * @returns Its samples, mono, -1 to 1, at `SAMPLE_RATE`.
   */
  public async clipOf(text: string): Promise<Float32Array> {
    const file = join(this.folder, `${clipNameOf(text)}.f32`);
    if (existsSync(file)) {
      const kept = readFileSync(file);
      return new Float32Array(kept.buffer.slice(kept.byteOffset, kept.byteOffset + kept.byteLength));
    }
    const said = await this.speaker(text);
    const clip = resampledOf(said.samples, said.sampleRate, SAMPLE_RATE);
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(`${file}.writing`, new Uint8Array(clip.buffer, clip.byteOffset, clip.byteLength));
    renameSync(`${file}.writing`, file);
    return clip;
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

  /**
   * How long each sentence takes to say, said now if it is not kept yet (`clipsOf`), so a page can give
   * it the time.
   *
   * @param texts - The sentences.
   * @returns Each sentence's seconds, by its words.
   */
  public async secondsOf(texts: readonly string[]): Promise<Record<string, number>> {
    const clips = await this.clipsOf(texts);
    return Object.fromEntries([...clips].map(([text, clip]) => [text, clip.length / SAMPLE_RATE]));
  }
}
