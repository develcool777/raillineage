import { NARRATION_GAPS } from './voice.constants';
import type { Narration } from './voice.types';

/**
 * What a clip of a video says, as it says it (`VideoClip.says`): its project's narration over its plan
 * (`CityVideo.narration`), or its closing over the plan's end card (`CityVideo.closing`), the sentences one after
 * another from the clip's start, a breath between them (`NARRATION_GAPS`), whatever is drawn as each is
 * said; and how long the clip must last for all of them to be said. A sentence whose length is not known
 * takes none.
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
 * When the words are said, ms from their clip's start: from the first sentence's start to the last one's end.
 *
 * @param narration - What is said.
 * @returns From when to when; `null` for nothing said.
 */
export const spokenSpanOf = (narration: Narration): { fromMs: number; toMs: number } | null => {
  const first = narration.said[0];
  return first ? { fromMs: first.atSeconds * 1000, toMs: (narration.seconds - NARRATION_GAPS.tail) * 1000 } : null;
};
