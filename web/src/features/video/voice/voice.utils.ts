import { NARRATION_GAPS } from './voice.constants';
import type { Narration } from './voice.types';

/**
 * A plan's narration as a video says it (`PlanInfo.narration`): its sentences one after another from the
 * plan's start, a breath between them (`NARRATION_GAPS`), whatever is drawn as each is said; and how long
 * the plan must play for all of them to be said. A sentence whose length is not known takes none.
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
 * How fast a plan plays with its narration over it, times the speed asked: at its own pace, or slower,
 * the whole of it evenly, if its narration would outlast it; never faster. It plays at least as long as
 * it does with its camera free (`freePlaybackSeconds`), which a camera that follows only lengthens.
 *
 * @param pace - Its own pace (`VideoBeat.pace`).
 * @param speed - The speed asked.
 * @param playSeconds - How long it plays at 1×, its camera free.
 * @param narration - Its narration.
 * @returns The pace.
 */
export const narratedPaceOf = (pace: number, speed: number, playSeconds: number, narration: Narration): number =>
  narration.seconds === 0 ? pace : Math.min(pace, playSeconds / (speed * narration.seconds));
