import type { KokoroTTS } from 'kokoro-js';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SAMPLE_RATE } from '../recorder/recorder.constants.ts';
import { CLIPS_FOLDER, MODEL_FOLDER, VOICE } from './voice.constants.ts';
import type { Speaker } from './voice.types.ts';
import { clipNameOf, resampledOf } from './voice.utils.ts';

/**
 * The voice's model, loaded: its runtime imported, its files fetched into `MODEL_FOLDER` the first time.
 *
 * @returns The model.
 */
const kokoroOf = async (): Promise<KokoroTTS> => {
  const [kokoro, transformers] = await Promise.all([import('kokoro-js'), import('@huggingface/transformers')]);
  transformers.env.cacheDir = MODEL_FOLDER;
  return kokoro.KokoroTTS.from_pretrained(VOICE.model, { dtype: VOICE.dtype, device: 'cpu' });
};

/**
 * The videos' voice, Kokoro (`VOICE`), run here on the CPU: its model loaded when the first sentence is
 * asked, and only then, so a video with nothing said never loads it.
 *
 * @returns What says a sentence in it.
 */
const kokoroSpeaker = (): Speaker => {
  let loaded: Promise<KokoroTTS> | null = null;
  return async text => {
    loaded ??= kokoroOf();
    const model = await loaded;
    const said = await model.generate(text, { voice: VOICE.name });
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
}
