/** A plan's narration, as a video says it: each sentence, from how long after the plan starts; and how long the plan must play for them, seconds. */
export type Narration = { said: { says: string; atSeconds: number }[]; seconds: number };
