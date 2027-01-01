/** What a clip of a video says, a plan's narration or its closing: each sentence, from how long after the clip starts; and how long the clip must last for them, seconds. */
export type Narration = { said: { says: string; atSeconds: number }[]; seconds: number };
