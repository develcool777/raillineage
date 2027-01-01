import type { ChangeOnMap, ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import type { Network } from '@raillineage/parser/network.types';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { emptyDrawing } from '../../src/steps/animation.utils';
import { playbackOf, renderStateOf, snapshotIn } from './playback.utils';
import type { FrameOptions, StartedStep } from './stepFrames.types';

/**
 * The first step after a date, started as the player starts it, and its frames drawn as the map
 * draws them.
 *
 * @param network - The network.
 * @param date - A day before the step.
 * @returns The step's animation, the state it starts in, and a way to draw its frames.
 */
export const stepAfter = (network: Network, date: string): StartedStep => {
  const playback = playbackOf(asCity(network));
  playback.player.seek(playback.facts.playheads.on(toTimestamp(date)));
  playback.player.skip();
  const active = playback.player.active;
  if (!active) throw new Error(`No step after ${date}`);
  const { animation } = active;
  const state = renderStateOf(playback);
  const draw = (progress: number, { holdProgress = 0 }: FrameOptions = {}) => {
    const drawing = emptyDrawing();
    const drawn = { ...state, base: animation.baseAt('draw', progress) };
    animation.draw({ state: drawn, snapshot: snapshotIn(playback, drawn), progress, holdProgress }, drawing);
    return drawing;
  };
  return { playback, animation, state, draw };
};

/**
 * The stretch a change runs along: an opening's or a return's, a closure's or a suspension's.
 *
 * @param change - The change, as the map plays it.
 * @returns Its stretch.
 */
export const stretchIn = (change: ChangeOnMap): ChangeStretch => {
  if (!('stretch' in change)) throw new Error(`The ${change.kind} at ${change.index} runs along no stretch`);
  return change.stretch;
};
