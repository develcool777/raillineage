import type { ChangeStretch, StretchSegment } from '@raillineage/engine/changeOnMap.types';
import type { NetworkEngine } from '@raillineage/engine/engine.service';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { sliceAlong } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { emptyCollection } from '../layers/snapshot.utils';
import { CHASE_AHEAD_KM, CHASE_BEHIND_KM, CHASE_SMOOTHING_KM, CHASE_STEADY_SAMPLES, CHASE_STEADY_SECONDS } from './animation.constants';
import type { BaseNetwork, ChaseTarget, GrowthMove, GrowthPace, StepDrawing, StretchTrack } from './animation.types';

/**
 * A drawing with nothing in it, for a frame to fill.
 *
 * @returns An empty step drawing.
 */
export const emptyDrawing = (): StepDrawing => ({
  lines: emptyCollection(),
  growing: emptyCollection(),
  highlight: 0,
  marks: 1,
  heads: emptyCollection(),
  reached: new Map(),
  highlighted: new Set(),
  fading: new Map(),
  outOfService: new Map(),
  changed: new Map(),
  links: emptyCollection(),
  linked: new Set(),
  chase: null,
});

/**
 * Whether a step asks the same of the network under it: a frame then has nothing to build again.
 *
 * @param first - One answer.
 * @param second - The other.
 * @returns True if they say the same.
 */
export const sameBase = (first: BaseNetwork, second: BaseNetwork): boolean => first.stepping === second.stepping && first.blend === second.blend;

/**
 * How long one run between stops takes, as a train runs it: speeding up to the pace, running at it,
 * braking to a stop; a run too short to reach the pace speeds up and brakes, no more.
 *
 * @param km - The run's length.
 * @param pace - The pace, and how long speeding up from a stop takes.
 * @returns Seconds at 1×.
 */
const runSeconds = (km: number, pace: GrowthPace): number => {
  const rampKm = (pace.kmPerSecond * pace.rampSeconds) / 2;
  if (km >= 2 * rampKm) return km / pace.kmPerSecond + pace.rampSeconds;
  return 2 * Math.sqrt((km * pace.rampSeconds) / pace.kmPerSecond);
};

/**
 * How far along a run the front is some seconds after it left its stop.
 *
 * @param seconds - Seconds at 1× since it left.
 * @param km - The run's length.
 * @param pace - The pace, and how long speeding up takes.
 * @returns Km from the stop, 0..`km`.
 */
const alongRun = (seconds: number, km: number, pace: GrowthPace): number => {
  const total = runSeconds(km, pace);
  const time = clamp(seconds, 0, total);
  const acceleration = pace.kmPerSecond / pace.rampSeconds;
  const ramp = Math.min(pace.rampSeconds, total / 2);
  if (time < ramp) return (acceleration * time * time) / 2;
  if (time > total - ramp) return km - (acceleration * (total - time) ** 2) / 2;
  return (acceleration * ramp * ramp) / 2 + pace.kmPerSecond * (time - ramp);
};

/**
 * A stretch's growth as runs: to each new station, where the front stops, then on to its end, if
 * it goes past the last.
 *
 * @param stops - Where along the stretch each new station is, km, in order.
 * @param totalKm - The stretch's length.
 * @returns The runs, in order.
 */
const movesOf = (stops: number[], totalKm: number): GrowthMove[] => {
  const moves: GrowthMove[] = [];
  let fromKm = 0;
  for (const stop of stops) {
    moves.push({ fromKm, km: Math.max(0, stop - fromKm), stops: true });
    fromKm = Math.max(fromKm, stop);
  }
  if (totalKm > fromKm + 1e-9) moves.push({ fromKm, km: totalKm - fromKm, stops: false });
  return moves;
};

/**
 * How long a stretch takes to grow: each run to the next stop, as a train runs it, and a stop at each
 * new station. Its length and its stations decide it, at one pace, never squeezed or stretched.
 *
 * @param stops - Where along the stretch each new station is, km, in order.
 * @param totalKm - The stretch's length.
 * @param pace - The pace.
 * @returns Seconds at 1×.
 */
export const growthSeconds = (stops: number[], totalKm: number, pace: GrowthPace): number =>
  movesOf(stops, totalKm).reduce((total, move) => total + runSeconds(move.km, pace) + (move.stops ? pace.stationSeconds : 0), 0);

/**
 * When the front gets to each stop, where it then waits `stationSeconds`.
 *
 * @param stops - Where along the stretch each stop is, km, in order.
 * @param totalKm - The stretch's length.
 * @param pace - The pace.
 * @returns Seconds at 1× from the start, one for each stop.
 */
export const arrivalSeconds = (stops: number[], totalKm: number, pace: GrowthPace): number[] => {
  const arrivals: number[] = [];
  let seconds = 0;
  for (const move of movesOf(stops, totalKm)) {
    seconds += runSeconds(move.km, pace);
    if (!move.stops) continue;
    arrivals.push(seconds);
    seconds += pace.stationSeconds;
  }
  return arrivals;
};

/**
 * How far a stretch's growth front has got: speeding up out of each stop, at the pace between,
 * braking into the next new station, where it waits; so every stretch, long or short, moves alike.
 *
 * @param seconds - Seconds at 1× since the stretch began to grow.
 * @param stops - Where along the stretch each new station is, km, in order.
 * @param totalKm - The stretch's length.
 * @param pace - The pace.
 * @returns The front's distance along the stretch, km.
 */
export const frontKmAt = (seconds: number, stops: number[], totalKm: number, pace: GrowthPace): number => {
  let left = seconds;
  for (const move of movesOf(stops, totalKm)) {
    const running = runSeconds(move.km, pace);
    if (left <= running) return move.fromKm + alongRun(left, move.km, pace);
    left -= running + (move.stops ? pace.stationSeconds : 0);
    if (left <= 0) return move.fromKm + move.km;
  }
  return totalKm;
};

/**
 * Where a stretch's front stops, km along the way it runs: each station it opens, or takes off the map.
 * A closure's front runs back from the stretch's far end, so its stops count from there.
 *
 * @param stretch - The stretch, as the facts give it (`ChangeOnMap.stretch`).
 * @param retracts - It is a closure's, its stretch played backwards.
 * @returns The stops, in the order the front gets to them.
 */
export const stopsAlong = (stretch: ChangeStretch, retracts: boolean): number[] => {
  const stops = stretch.stations.filter(station => station.stop).map(station => station.km);
  return retracts ? stops.map(km => stretch.totalKm - km).toReversed() : stops;
};

/**
 * A stretch's segments with their track, for the map to draw along.
 *
 * @param parts - The segments, as the facts give them.
 * @param index - The network, indexed: each segment's track.
 * @returns Each with its track, in the same order.
 */
export const withTrack = (parts: readonly StretchSegment[], index: NetworkEngine['index']): StretchTrack[] =>
  parts.map(part => ({ ...part, track: required(index.segments[part.segment], `segment ${part.segment}`) }));

/**
 * A point some way along a path, at either end beyond it.
 *
 * @param path - The path's segments, in order.
 * @param km - How far along, from where the path starts.
 * @returns The point.
 */
export const pointAlong = (path: readonly StretchTrack[], km: number): LngLat => {
  const startKm = path[0]?.startKm ?? 0;
  for (const [position, part] of path.entries()) {
    const along = km + startKm - part.startKm;
    if (along > part.track.lengthKm && position < path.length - 1) continue;
    const { track } = part;
    const sliced = part.fromStationA
      ? sliceAlong(track.coordinates, track.distances, clamp(along, 0, track.lengthKm))
      : sliceAlong(track.reversedCoordinates, track.reversedDistances, clamp(along, 0, track.lengthKm));
    return required(sliced.at(-1), 'a point along a segment');
  }
  return [0, 0];
};

/**
 * How far along a stretch a camera following its front is: where the front is on the whole over a
 * moment either side, so it glides past each station the front stops at, at the front's own pace
 * between them. The moment narrows to nothing at the stretch's start and end, where the camera is
 * on the front itself.
 *
 * @param seconds - Seconds at 1× since the stretch began to grow, or retract.
 * @param drawSeconds - How long it takes.
 * @param frontAt - How far along the front is at a moment, km.
 * @returns The camera's distance along the stretch, km.
 */
export const chaseKmAt = (seconds: number, drawSeconds: number, frontAt: (seconds: number) => number): number => {
  const time = clamp(seconds, 0, drawSeconds);
  const reach = Math.min(CHASE_STEADY_SECONDS, time, drawSeconds - time);
  let sum = 0;
  for (let sample = 0; sample < CHASE_STEADY_SAMPLES; sample++) sum += frontAt(time + reach * ((2 * sample) / (CHASE_STEADY_SAMPLES - 1) - 1));
  return sum / CHASE_STEADY_SAMPLES;
};

/**
 * Where a camera following a front looks from, and which way: the line's middle over a short
 * stretch round the front, so a sharp bend is rounded, not turned on the spot; and the way from a
 * little behind the front to a little ahead of it, so the camera starts turning before the bend.
 * At the path's ends the stretch shrinks to the front itself.
 *
 * @param path - The way the camera follows (`ChangeStretch.path`).
 * @param frontKm - How far along it the front is, from the stretch's start.
 * @param backwards - The front runs back towards the start, as a closed stretch retracts.
 * @returns The point and the way.
 */
export const chaseAlong = (path: readonly StretchTrack[], frontKm: number, backwards = false): ChaseTarget => {
  const first = path[0];
  const last = path.at(-1);
  const lengthKm = first && last ? last.startKm + last.track.lengthKm - first.startKm : 0;
  const km = clamp(frontKm - (first?.startKm ?? 0), 0, lengthKm);
  const reach = Math.min(CHASE_SMOOTHING_KM, km, lengthKm - km);
  const samples = [-1, -0.5, 0, 0.5, 1].map(share => pointAlong(path, km + share * reach));
  const center: LngLat = [
    samples.reduce((sum, point) => sum + point[0], 0) / samples.length,
    samples.reduce((sum, point) => sum + point[1], 0) / samples.length,
  ];
  const direction = backwards ? -1 : 1;
  const along = (offsetKm: number) => pointAlong(path, clamp(km + offsetKm * direction, 0, lengthKm));
  return { center, behind: along(-CHASE_BEHIND_KM), ahead: along(CHASE_AHEAD_KM) };
};
