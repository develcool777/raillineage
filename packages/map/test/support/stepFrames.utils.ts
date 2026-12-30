import type { ChangeOnMap, ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { emptyDrawing } from '../../src/steps/animation.utils';
import { playbackOf, renderStateOf, snapshotIn, standAt, startNext } from './playback.utils';
import { ONE_KM } from './stepFrames.constants';
import type { FrameOptions, StartedStep } from './stepFrames.types';

/**
 * The tiny network with blue also on a branch from D to a station E of its own, drawn from E, which
 * closes with blue's B – C in 1950: E is left with no line.
 *
 * @returns The network.
 */
export const withBranch = (): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [4 * ONE_KM, 51.5] };
  network.segments.push({
    stationA: stationId('e'),
    stationB: stationId('d'),
    lines: { [lineId('blue')]: { open: '1930-01-01', close: '1950-01-01' } },
    coordinates: [
      [4 * ONE_KM, 51.5],
      [3 * ONE_KM, 51.5],
    ],
  });
  return network;
};

/**
 * The first step after a date, started as playing starts it, and its frames drawn as the map
 * draws them.
 *
 * @param network - The network.
 * @param date - A day before the step.
 * @returns The step's animation, the state it starts in, and a way to draw its frames.
 */
export const stepAfter = (network: Network, date: string): StartedStep => {
  const playback = playbackOf(asCity(network));
  standAt(playback, playback.facts.playheads.on(toTimestamp(date)));
  startNext(playback);
  const animation = required(playback.position.animation ?? undefined, 'the step started');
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
