import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { Playhead } from '@raillineage/engine/facts.types';
import { CameraPlan } from './planning/camera.service';
import type { CameraPose, CameraSetup } from './planning/camera.types';
import { fitOf } from './planning/mercator.utils';
import { Player } from './playback/player.service';
import { NO_COVER, WORLD_VIEW } from './transitMap.constants';
import type { MapProps, PlaySeen, TimeState } from './transitMap.types';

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
 * How long a play of a network lasts, from its history's start to where it ends, seconds at 1×, seen as
 * asked: the map's own player, each change waiting for its camera's move there, every move planned
 * ahead by the map's own planner (`CameraPlan`) from where the camera opens, as a map playing it frame
 * by frame plans them one by one. Its speed scales all of it but the shortest moves (`MIN_MOVE_MS`, at
 * any speed), so an app that plays a history in a length of its own, at up to 1/0.7×, plays it at this
 * over that length.
 *
 * @param facts - The network.
 * @param seen - How it is seen, in a frame of a size, from where its camera opens.
 * @returns The seconds.
 */
export const playSecondsOf = (facts: NetworkFacts, seen: PlaySeen): number => {
  const { size, opening, ...props } = seen;
  const setup: CameraSetup = { ...props, speed: 1, frame: { ...size, cover: NO_COVER } };
  const framed = opening.bounds && fitOf(opening.bounds, setup.frame, opening.padding, Infinity, 0);
  const camera: CameraPose = { ...(framed ?? WORLD_VIEW), bearing: 0, pitch: 0 };
  const plan = new CameraPlan(facts);
  const player = new Player(
    facts,
    () => setup,
    step => plan.shoot(step, step.start, camera, setup),
  );
  player.play(facts.playheads.start());
  const from = player.seconds;
  player.tick(Infinity);
  return player.seconds - from;
};
