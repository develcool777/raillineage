/** A sentence said: its samples, mono, -1 to 1, at a rate, samples a second. */
type Speech = { samples: Float32Array; sampleRate: number };

/** What says a sentence: the voice's model, or a stand-in where none can run. */
export type Speaker = (text: string) => Promise<Speech>;

/** A sentence to be said into a file, as the command is given it. */
export type Saying = { text: string; out: string };
