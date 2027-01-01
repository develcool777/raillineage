/** A sentence said: its samples, mono, -1 to 1, at a rate, samples a second. */
type Speech = { samples: Float32Array; sampleRate: number };

/** A stretch of a sentence: words the voice reads as it reads English, or a name it is given the sounds of (`phonemes`, the voice's own). */
export type SpokenPiece = { text: string; phonemes: string | null };

/** What says a sentence: the voice's model, or a stand-in where none can run. */
export type Speaker = (text: string) => Promise<Speech>;

/** A sentence to be said into a file, as the command is given it. */
export type Saying = { text: string; out: string };
