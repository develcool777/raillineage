/** What a video says over a scene, a plan's narration or its closing: each sentence, from how long after the scene starts; and how long the scene must last for them, seconds. */
export type Narration = { said: { says: string; atSeconds: number }[]; seconds: number };
