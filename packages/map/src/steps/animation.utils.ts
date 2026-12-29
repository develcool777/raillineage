import type { StretchSegment } from '@raillineage/engine/changeOnMap.types';
import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { pointFrom } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { emptyCollection } from '../layers/snapshot.utils';
import { CHASE_AHEAD_KM, CHASE_BEHIND_KM, CHASE_SMOOTHING_KM, CHASE_STEADY_SAMPLES, CHASE_STEADY_SECONDS } from './animation.constants';
import type { BaseNetwork, ChaseTarget, StepDrawing, StretchTrack } from './animation.types';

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
 * A stretch's segments with their track, for the map to draw along.
 *
 * @param parts - The segments, as the facts give them.
 * @param geometry - Where the network's track runs, by id.
 * @returns Each with its track, in the same order.
 */
export const withTrack = (parts: readonly StretchSegment[], geometry: NetworkGeometry): StretchTrack[] =>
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
  const along = (offsetKm: number) => pointAlong(path, clamp(km + offsetKm * direction, 0, lengthKm));
  return { center, behind: along(-CHASE_BEHIND_KM), ahead: along(CHASE_AHEAD_KM) };
};
