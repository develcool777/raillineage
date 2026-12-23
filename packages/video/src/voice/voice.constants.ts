import { fileURLToPath } from 'node:url';

/** The package's own folder, whatever folder the command is run from. */
const PACKAGE_FOLDER = fileURLToPath(new URL('../../', import.meta.url));

/**
 * The videos' voice: Kokoro (82 million parameters, Apache 2.0, so a video needs no credit for it), its
 * ONNX build run on the CPU by Transformers.js, at full precision, in its voice `af_heart`, chosen for
 * the clearest speech of those heard. A sentence is said the same each time it is asked.
 */
export const VOICE = { model: 'onnx-community/Kokoro-82M-v1.0-ONNX', dtype: 'fp32', name: 'af_heart' } as const;

/** Where the voice's model is kept once fetched (some 300 MB, the first sentence's wait), in the package's `.cache/`. */
export const MODEL_FOLDER = `${PACKAGE_FOLDER}.cache/models`;

/** Where each sentence said is kept, at the soundtrack's rate, by its text and the voice (`clipNameOf`), in the package's `.cache/`. */
export const CLIPS_FOLDER = `${PACKAGE_FOLDER}.cache/voice`;

/**
 * How far either side of a sample a resampled one reads, in the slower rate's samples: a windowed sinc
 * this wide keeps speech's every frequency and leaves no echo of them above it.
 */
export const RESAMPLE_TAPS = 16;

/**
 * A name given by its sounds in a sentence, as Kokoro writes one: `[Gocław](/ɡˈɔtswɑf/)`, the name, then
 * its sounds in the voice's phonemes between slashes (`markedOf`, `piecesOf`); a name up to 100
 * characters, its sounds up to 200.
 */
export const SOUNDS_MARK = /\[([^\]]{1,100})\]\(\/([^/]{1,200})\/\)/gu;

/** The most sentences one request may ask the length of, and the longest each may be, in characters: a video's plan, with room. */
export const SENTENCES_ASKED = { most: 200, longest: 1000 };
