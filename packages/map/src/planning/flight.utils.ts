import { EASE_MOST_SPEEDUP, FLIGHT_CURVE, MIN_MAP_ZOOM, MOVE_EASING, MOVE_EASING_HALVINGS, STILL_FLIGHT_PX } from './camera.constants';
import type { CameraFrame, CameraMove, CameraPose } from './camera.types';
import { lngLatAt, mercatorOf, worldPixelsAt } from './mercator.utils';

/**
 * One coordinate of a cubic Bézier curve from 0 to 1, some way along it.
 *
 * @param along - How far along, 0..1.
 * @param first - The coordinate of its first control point.
 * @param second - The coordinate of its second.
 * @returns The coordinate there.
 */
const bezierAt = (along: number, first: number, second: number): number =>
  3 * first * along * (1 - along) ** 2 + 3 * second * along ** 2 * (1 - along) + along ** 3;

/**
 * How far through a move the camera is at a share of its time: MapLibre's easing (`MOVE_EASING`), slow to
 * set off, quick through, slow to arrive.
 *
 * @param share - The share of its time gone, 0..1.
 * @returns The share of the move made, 0..1.
 */
export const easedAt = (share: number): number => {
  if (share <= 0) return 0;
  if (share >= 1) return 1;
  let low = 0;
  let high = 1;
  for (let halving = 0; halving < MOVE_EASING_HALVINGS; halving++) {
    const middle = (low + high) / 2;
    if (bezierAt(middle, MOVE_EASING.x1, MOVE_EASING.x2) < share) low = middle;
    else high = middle;
  }
  return bezierAt((low + high) / 2, MOVE_EASING.y1, MOVE_EASING.y2);
};

/**
 * The shorter way round from one bearing to another.
 *
 * @param from - The bearing turned from, degrees.
 * @param to - The bearing turned to.
 * @returns The turn, degrees, at most half a turn either way: clockwise positive.
 */
export const turnBetween = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

/**
 * Which way a camera faces, and how far it is tilted, a share of the way through a move: evenly, the
 * shorter way round.
 *
 * @param from - Where it sets off.
 * @param to - Where it ends.
 * @param made - The share of the move made.
 * @returns Its bearing and pitch.
 */
const turnedAt = (from: CameraPose, to: CameraPose, made: number): Pick<CameraPose, 'bearing' | 'pitch'> => ({
  bearing: from.bearing + turnBetween(from.bearing, to.bearing) * made,
  pitch: from.pitch + (to.pitch - from.pitch) * made,
});

/**
 * An ease from one pose to another, as MapLibre's `easeTo` moves: straight there, its zoom changing
 * evenly, its centre ahead of the zoom as it closes in and behind it as it draws back, so what it moves
 * to is in view as it gets there.
 *
 * @param from - Where it sets off.
 * @param to - Where it ends.
 * @returns The move.
 */
export const easeOf = (from: CameraPose, to: CameraPose): CameraMove => {
  const [fromX, fromY] = mercatorOf(from.center);
  const [toX, toY] = mercatorOf(to.center);
  const scale = 2 ** (to.zoom - from.zoom);
  const speedup = to.zoom > from.zoom ? Math.min(EASE_MOST_SPEEDUP, scale) : Math.max(1 / EASE_MOST_SPEEDUP, scale);
  return share => {
    const made = easedAt(share);
    if (made >= 1) return to;
    const along = made * speedup ** (1 - made);
    return {
      center: lngLatAt([fromX + (toX - fromX) * along, fromY + (toY - fromY) * along]),
      zoom: from.zoom + (to.zoom - from.zoom) * made,
      ...turnedAt(from, to, made),
    };
  };
};

/**
 * A flight that only zooms, its centre still: how MapLibre's flight goes where it has no way to cross.
 *
 * @param from - Where it sets off.
 * @param to - Where it ends: its centre the same.
 * @param rho - How much the flight rises as it goes far.
 * @param spans - How much it sees across as it sets off, and of that as it ends, pixels.
 * @returns The move.
 */
const zoomOf = (from: CameraPose, to: CameraPose, rho: number, spans: readonly [number, number]): CameraMove => {
  const [start, end] = spans;
  const closing = end < start ? 1 : -1;
  const length = Math.abs(Math.log(end / start)) / rho;
  return share => {
    const made = easedAt(share);
    if (made >= 1) return to;
    return { center: from.center, zoom: from.zoom + (closing * rho * made * length) / Math.LN2, ...turnedAt(from, to, made) };
  };
};

/**
 * A flight from one pose to another, as MapLibre's `flyTo` moves (van Wijk and Nuij's smooth zoom and
 * pan): it rises as it goes far and comes down there, so it never crosses a city close up, never higher
 * than `minZoom`; the farther it goes, the higher. It turns and tilts evenly on the way.
 *
 * @param from - Where it sets off.
 * @param to - Where it ends.
 * @param minZoom - The farthest out it rises; `null` for as far as its arc takes it, short of the map's own farthest (`MIN_MAP_ZOOM`).
 * @param frame - What it frames into: how much it sees across sets how high it rises.
 * @returns The move.
 */
export const flightOf = (from: CameraPose, to: CameraPose, minZoom: number | null, frame: CameraFrame): CameraMove => {
  const [fromX, fromY] = mercatorOf(from.center);
  const [toX, toY] = mercatorOf(to.center);
  // Pixels at the zoom it sets off at: the way across, what it sees across as it sets off, and of that as it ends.
  const way = Math.hypot(toX - fromX, toY - fromY) * worldPixelsAt(from.zoom);
  const start = Math.max(frame.width, frame.height);
  const end = start / 2 ** (to.zoom - from.zoom);
  // A flight rising past its lowest zoom curves less, so its arc tops out there.
  const lowest = Math.min(minZoom ?? MIN_MAP_ZOOM, from.zoom, to.zoom);
  const rho = Math.min(FLIGHT_CURVE, Math.sqrt((start / 2 ** (lowest - from.zoom) / way) * 2));
  const rho2 = rho * rho;
  // How far it zooms out, at either end of its arc.
  const outAt = (descent: boolean): number => {
    const balance = (end * end - start * start + (descent ? -1 : 1) * rho2 * rho2 * way * way) / (2 * (descent ? end : start) * rho2 * way);
    return Math.log(Math.sqrt(balance * balance + 1) - balance);
  };
  const rise = outAt(false);
  const length = (outAt(true) - rise) / rho;
  if (way < STILL_FLIGHT_PX || !Number.isFinite(length))
    return Math.abs(start - end) < STILL_FLIGHT_PX ? easeOf(from, to) : zoomOf(from, to, rho, [start, end]);
  return share => {
    const made = easedAt(share);
    if (made >= 1) return to;
    const flown = made * length;
    const moved = (start * ((Math.cosh(rise) * Math.tanh(rise + rho * flown) - Math.sinh(rise)) / rho2)) / way;
    return {
      center: lngLatAt([fromX + (toX - fromX) * moved, fromY + (toY - fromY) * moved]),
      zoom: from.zoom + Math.log2(Math.cosh(rise + rho * flown) / Math.cosh(rise)),
      ...turnedAt(from, to, made),
    };
  };
};
