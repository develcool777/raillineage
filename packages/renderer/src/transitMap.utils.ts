import { engineOf } from '@raillineage/network/engine.utils';
import type { NetworkFacts } from '@raillineage/network/facts.service';
import type { Playhead } from '@raillineage/network/facts.types';
import { leadInSeconds, playerOf } from './playback/player.utils';
import { MAX_FRAME_SECONDS } from './transitMap.constants';
import type { MapProps, TimeState, ViewMode } from './transitMap.types';

/**
 * Where a network's map stands as it is given the network.
 *
 * @param playheads - The network's playheads.
 * @param arrival - The `arrival` prop.
 * @returns The playhead: the moment asked for on this network, or where it rests.
 */
export const arrivalPlayhead = (playheads: NetworkFacts['playheads'], arrival: MapProps['arrival']): Playhead =>
  arrival ? playheads.atMoment(arrival) : playheads.rest();

/**
 * What the `time` event says of a playhead, the one way it is said.
 *
 * @param facts - The network.
 * @param playhead - Where the map is.
 * @param motion - How the map stands there.
 * @param motion.inPlan - It shows a plan.
 * @param motion.playing - It plays.
 * @returns The time state: the network's size there as the facts count it.
 */
export const timeStateOf = (facts: NetworkFacts, playhead: Playhead, motion: Pick<TimeState, 'inPlan' | 'playing'>): TimeState => ({
  ...playhead,
  atToday: facts.playheads.isToday(playhead),
  atRest: facts.playheads.isRest(playhead),
  ...motion,
  stats: facts.asOf(playhead).stats(),
});

/**
 * What a map given a network will say of it on its next frame: for an app to read the new network from
 * the moment it gives it, never the old one's cursor against the new one's facts.
 *
 * @param facts - The network.
 * @param arrival - The `arrival` prop given with it.
 * @returns Its time state, paused, as a map given a network is.
 */
export const arrivalTimeOf = (facts: NetworkFacts, arrival: MapProps['arrival']): TimeState => {
  const playhead = arrivalPlayhead(facts.playheads, arrival);
  return timeStateOf(facts, playhead, { inPlan: facts.playheads.inPlan(playhead), playing: false });
};

/**
 * How long a map takes to play a network through, from its history's start to where it ends, at 1×,
 * its camera free (`camera: 'free'`): the map's own player (`playerOf`), each change waiting as for a
 * camera that does not move (`leadInSeconds`), ticked as the map ticks. Its speed scales all of it, so
 * an app that plays a history in a length of its own plays it at this over that length.
 *
 * @param facts - The network.
 * @param viewMode - How it is seen: a stretch grows at its view's pace.
 * @returns The seconds.
 */
export const freePlaybackSeconds = (facts: NetworkFacts, viewMode: ViewMode): number => {
  const player = playerOf(engineOf(facts), () => ({ speed: 1, leastStepSeconds: {}, viewMode }));
  player.play(facts.playheads.start());
  let seconds = 0;
  while (player.playing) {
    const events = player.tick(MAX_FRAME_SECONDS);
    if (events.some(event => event.type === 'stepStart')) player.retimeLeadIn(leadInSeconds(0, player.speed));
    seconds += MAX_FRAME_SECONDS;
  }
  return seconds;
};
