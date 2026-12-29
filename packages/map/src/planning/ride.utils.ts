import type { StretchSegment } from '@raillineage/engine/changeOnMap.types';
import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import { RADIANS_PER_DEGREE } from '@raillineage/utils/geometry.constants';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { offsetKm, pointFrom } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import {
  CHASE_AHEAD_KM,
  CHASE_BEHIND_KM,
  CHASE_SMOOTHING_KM,
  CHASE_STEADY_SAMPLES,
  CHASE_STEADY_SECONDS,
  CLOSE_UP_ZOOM,
  MIN_TURN_KM,
  RIDE_STEP_SECONDS,
  TURN_RATE,
  VIEW_3D_PITCH,
} from './camera.constants';
import type { CameraPose, ChaseTarget, Ride, RideCourse, StretchTrack } from './camera.types';
import { turnBetween } from './flight.utils';

/**
 * A stretch's segments with their track, for the map to draw along and the camera to ride.
 *
 * @param parts - The segments, as the facts give them.
 * @param geometry - Where the network's track runs, by id.
 * @returns Each with its track, in the same order.
 */
export const withTrack = (parts: readonly StretchSegment[], geometry: Pick<NetworkGeometry, 'trackOf'>): StretchTrack[] =>
  parts.map(part => ({ ...part, track: geometry.trackOf(part.segment) }));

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
    return pointFrom(part.track, part.fromStationA, clamp(along, 0, part.track.lengthKm));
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
  const along = (byKm: number) => pointAlong(path, clamp(km + byKm * direction, 0, lengthKm));
  return { center, behind: along(-CHASE_BEHIND_KM), ahead: along(CHASE_AHEAD_KM) };
};

/**
 * Where a camera riding a stretch looks from, and which way the line goes on, some seconds into its drawing.
 *
 * @param course - The stretch, as it is ridden.
 * @param seconds - Seconds at 1× into its drawing.
 * @returns The point and the way.
 */
export const chaseOf = (course: RideCourse, seconds: number): ChaseTarget =>
  chaseAlong(course.path, chaseKmAt(seconds, course.drawSeconds, course.frontAt), course.backwards);

/**
 * The way from one point to another.
 *
 * @param from - Where from.
 * @param to - Where to.
 * @returns Degrees clockwise from north; `null` when the two are about the same point.
 */
export const bearingBetween = (from: LngLat, to: LngLat): number | null => {
  const [east, north] = offsetKm(from, to);
  return Math.hypot(east, north) < MIN_TURN_KM ? null : Math.atan2(east, north) / RADIANS_PER_DEGREE;
};

/**
 * The way the camera faces as it rides a stretch, every `RIDE_STEP_SECONDS` from where the ride starts
 * until the stretch is drawn: it turns, slowly, to face the way the line goes on (`TURN_RATE`, in real
 * time, so at the playback's speed), and a sharp bend is taken in a sweep, never a jolt; where the line
 * gives no way, it keeps its own.
 *
 * @param course - The stretch, as it is ridden.
 * @param fromSeconds - Seconds at 1× into its drawing the ride starts at.
 * @param bearing - The way the camera faces as it starts.
 * @param speed - The playback's speed.
 * @returns The bearings, the first the one it starts with, the last as the stretch is drawn whole.
 */
export const rideBearingsOf = (course: RideCourse, fromSeconds: number, bearing: number, speed: number): number[] => {
  const steps = Math.max(0, Math.ceil((course.drawSeconds - fromSeconds) / RIDE_STEP_SECONDS));
  const turned = 1 - Math.exp((-RIDE_STEP_SECONDS / speed) * TURN_RATE);
  const bearings = [bearing];
  let facing = bearing;
  for (let step = 1; step <= steps; step++) {
    const { behind, ahead } = chaseOf(course, fromSeconds + step * RIDE_STEP_SECONDS);
    const heading = bearingBetween(behind, ahead);
    if (heading !== null) facing += turnBetween(facing, heading) * turned;
    bearings.push(facing);
  }
  return bearings;
};

/**
 * Where a camera riding a stretch is at a time: close up, tilted, on the line's middle round the front,
 * facing the way its turn has come to by then.
 *
 * @param ride - The ride.
 * @param seconds - Seconds at 1× into the play; held to the ride.
 * @returns The pose.
 */
export const ridePoseAt = (ride: Ride, seconds: number): CameraPose => {
  const { course, fromSeconds, bearings } = ride;
  const drawn = clamp(seconds - ride.drawStart, fromSeconds, course.drawSeconds);
  const step = (drawn - fromSeconds) / RIDE_STEP_SECONDS;
  const before = Math.floor(step);
  const from = required(bearings[before], `the ride's bearing ${before}`);
  // Drawn whole, it faces as it last turned.
  const next = bearings[before + 1] ?? from;
  return { center: chaseOf(course, drawn).center, zoom: CLOSE_UP_ZOOM, pitch: VIEW_3D_PITCH, bearing: from + (next - from) * (step - before) };
};
