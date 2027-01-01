import { NARRATION_GAPS } from './voice.constants';
import type { Narration } from './voice.types';

/**
 * What a video says over a scene, as it says it: a plan's narration over the plan (`PlanInfo.narration`),
 * or its closing over its end card (`PlanInfo.closing`), the sentences one after another from the scene's
 * start, a breath between them (`NARRATION_GAPS`), whatever is drawn as each is said; and how long the
 * scene must last for all of them to be said. A sentence whose length is not known takes none.
 *
 * @param sentences - The sentences, in order.
 * @param seconds - How long each takes to say, by its words.
 * @returns When each is said, and how long it all takes; none for no sentences.
 */
export const narrationOf = (sentences: readonly string[], seconds: Readonly<Record<string, number>>): Narration => {
  let next = NARRATION_GAPS.lead;
  const said = sentences.map(says => {
    const sentence = { says, atSeconds: next };
    next += (seconds[says] ?? 0) + NARRATION_GAPS.breath;
    return sentence;
  });
  return { said, seconds: said.length === 0 ? 0 : next - NARRATION_GAPS.breath + NARRATION_GAPS.tail };
};

/**
 * When the words are said, ms from the scene's start: from the first sentence's start to the last one's end.
 *
 * @param narration - What is said.
 * @returns From when to when; `null` for nothing said.
 */
export const spokenSpanOf = (narration: Narration): { fromMs: number; toMs: number } | null => {
  const first = narration.said[0];
  return first ? { fromMs: first.atSeconds * 1000, toMs: (narration.seconds - NARRATION_GAPS.tail) * 1000 } : null;
};

/**
 * How fast a plan plays with its narration over it, times the speed asked, from how long it lasts at a
 * pace: at that pace, or slower, the whole of it evenly, if its narration would outlast it; never faster.
 * Its length is its film's (`videoFilmOf`), its camera's every move planned ahead; slowed so, all of it
 * lasts longer but the camera's shortest moves (`MIN_MOVE_MS`), so it comes near the words' length, and
 * nearer measured again (`NARRATION_FIT`).
 *
 * @param pace - The pace it was measured at (`VideoBeat.pace`, at first).
 * @param seconds - How long it lasts at that pace, seconds.
 * @param narration - Its narration.
 * @returns The pace.
 */
export const narratedPaceOf = (pace: number, seconds: number, narration: Narration): number =>
  narration.seconds === 0 ? pace : Math.min(pace, (pace * seconds) / narration.seconds);
