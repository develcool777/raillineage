import type { ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import { clamp } from '@raillineage/utils/number.utils';
import { easeInOut } from './easing.utils';
import type { GrowthMove, GrowthPace, StepTiming } from './schedule.types';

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
const movesOf = (stops: readonly number[], totalKm: number): GrowthMove[] => {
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
export const growthSeconds = (stops: readonly number[], totalKm: number, pace: GrowthPace): number =>
  movesOf(stops, totalKm).reduce((total, move) => total + runSeconds(move.km, pace) + (move.stops ? pace.stationSeconds : 0), 0);

/**
 * When the front gets to each stop, where it then waits `stationSeconds`.
 *
 * @param stops - Where along the stretch each stop is, km, in order.
 * @param totalKm - The stretch's length.
 * @param pace - The pace.
 * @returns Seconds at 1× from the start, one for each stop.
 */
export const arrivalSeconds = (stops: readonly number[], totalKm: number, pace: GrowthPace): number[] => {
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
 * How far a ridden front has run from where it set off: speeding up out of each stop, at the pace
 * between, braking into the next station it stops at, where it waits; so every stretch, long or short,
 * moves alike.
 *
 * @param seconds - Seconds at 1× since it set off.
 * @param stops - Where along its run it stops, km, in order.
 * @param totalKm - The run's length.
 * @param pace - The pace.
 * @returns How far it has run, km.
 */
const runKmAt = (seconds: number, stops: readonly number[], totalKm: number, pace: GrowthPace): number => {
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
 * Where a change's front is along its stretch some seconds into its drawing, km from where the stretch
 * grows (`ChangeOnMap.stretch`): ridden, as a train runs, stopping at each station; else in one sweep,
 * easing in and out, however long the stretch; a closure's, for good or for a spell, back from the
 * stretch's far end. The step draws its stretch up to it, and a camera riding along follows it.
 *
 * @param seconds - Seconds at 1× into its drawing.
 * @param timing - How it plays, as its schedule times it (`stepTimingOf`).
 * @param totalKm - The stretch's length.
 * @returns The front's distance from where the stretch grows, km.
 */
export const frontKmAt = (seconds: number, timing: StepTiming, totalKm: number): number => {
  const run = timing.ridden ? runKmAt(seconds, timing.stops, totalKm, timing.pace) : totalKm * easeInOut(clamp(seconds / timing.drawSeconds, 0, 1));
  return timing.retracts ? totalKm - run : run;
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
