import type { ChangeInfo } from '@raillineage/network/facts.types';
import { VOICE_TAIL_SECONDS } from './voice.constants';

/**
 * The sentences a video's changes say (`ChangeInfo.says`), each once, in the order they are said.
 *
 * @param changes - The changes it plays.
 * @returns The sentences.
 */
export const sentencesSaidIn = (changes: readonly ChangeInfo[]): string[] => [...new Set(changes.flatMap(change => change.says ?? []))];

/**
 * How long each change that says something plays at least, real seconds by its index, as the map
 * takes it (`MapProps.leastStepSeconds`): its sentence, said from its start, and a breath after it
 * (`VOICE_TAIL_SECONDS`). A sentence whose length is not known is held for nothing.
 *
 * @param changes - The changes it plays.
 * @param seconds - How long each sentence takes to say, by its words.
 * @returns The least seconds, by the change's index.
 */
export const leastStepSecondsOf = (changes: readonly ChangeInfo[], seconds: Readonly<Record<string, number>>): Record<number, number> =>
  Object.fromEntries(
    changes.flatMap(change => {
      const said = change.says === null ? undefined : seconds[change.says];
      return said === undefined ? [] : [[change.index, said + VOICE_TAIL_SECONDS]];
    }),
  );
