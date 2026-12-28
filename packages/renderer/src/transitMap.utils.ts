import { engineOf } from '@raillineage/network/engine.utils';
import type { NetworkFacts } from '@raillineage/network/facts.service';
import type { Playhead } from '@raillineage/network/facts.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { boundsOf, distanceKm } from '@raillineage/utils/geometry.utils';
import { chaseFlightMsOf, framingMsOf, ridesAlong } from './playback/camera.utils';
import { CAMERA_PRE_SECONDS } from './playback/player.constants';
import { leadInSeconds, playerOf } from './playback/player.utils';
import type { StepAnimation } from './steps/animation.service';
import { MAX_FRAME_SECONDS } from './transitMap.constants';
import type { MapProps, TimeState } from './transitMap.types';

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
 * Where a camera following playback goes for a change, and how long it takes to get there, ms at 1×, as
 * `CameraDirector.focusStep` moves it: none for a free camera or a change with nothing to frame; in 3D,
 * following, a stretch ridden, its flight from where the camera is to where the stretch starts
 * (`chaseFlightMsOf`), the longest for a camera not yet anywhere, and then on along it to its end; any
 * other, a framing (`framingMsOf`), to the middle of what it frames. A camera that already frames a
 * change stays, which only the map's view can tell: every framing here moves, the longest it can take.
 *
 * @param seen - How the map is seen, and how its camera follows playback.
 * @param animation - The change's animation, as it starts.
 * @param onMap - Where each station already on the map is, which `overview` frames with the change.
 * @param from - Where the camera looks from; `null` for not yet anywhere.
 * @returns How long the move takes, and where the camera is once the change is drawn.
 */
const moveToChangeOf = (
  seen: Pick<MapProps, 'viewMode' | 'camera'>,
  animation: StepAnimation,
  onMap: LngLat[],
  from: LngLat | null,
): { ms: number; to: LngLat | null } => {
  const leastMs = CAMERA_PRE_SECONDS * 1000;
  const bounds = seen.camera === 'free' ? null : boundsOf([...animation.cameraPoints(), ...(seen.camera === 'overview' ? onMap : [])]);
  if (!bounds) return { ms: 0, to: from };
  const [[west, south], [east, north]] = bounds;
  const middle: LngLat = [(west + east) / 2, (south + north) / 2];
  if (!ridesAlong(seen, animation)) return { ms: framingMsOf(leastMs), to: middle };
  const start = animation.startPoint() ?? middle;
  return { ms: chaseFlightMsOf(from ? distanceKm(from, start) : Infinity, 1, leastMs), to: animation.endPoint() ?? start };
};

/**
 * How long a map takes to play a network through, from its history's start to where it ends, at 1×,
 * seen as asked: the map's own player (`playerOf`), ticked as the map ticks, each change waiting for its
 * camera's move to it (`leadInSeconds`), a free camera's a beat, a following one's its flight there
 * (`moveToChangeOf`). Its speed scales all of it but the shortest moves (`MIN_MOVE_MS`, at any speed), so
 * an app that plays a history in a length of its own, at up to 1/0.7×, plays it at this over that length.
 *
 * @param facts - The network.
 * @param seen - How it is seen, a stretch growing at its view's pace, and how its camera follows playback.
 * @returns The seconds.
 */
export const playbackSeconds = (facts: NetworkFacts, seen: Pick<MapProps, 'viewMode' | 'camera'>): number => {
  const { index, timeline } = engineOf(facts);
  const player = playerOf(engineOf(facts), () => ({ speed: 1, viewMode: seen.viewMode }));
  player.play(facts.playheads.start());
  let seconds = 0;
  let camera: LngLat | null = null;
  while (player.playing) {
    const events = player.tick(MAX_FRAME_SECONDS);
    const active = player.active;
    if (active && events.some(event => event.type === 'stepStart')) {
      const onMap = seen.camera === 'overview' ? [...timeline.stationsOnMap(player.cursor)].map(station => index.coordOf(station)) : [];
      const move = moveToChangeOf(seen, active.animation, onMap, camera);
      camera = move.to;
      player.retimeLeadIn(leadInSeconds(move.ms, 1));
    }
    seconds += MAX_FRAME_SECONDS;
  }
  return seconds;
};
