import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { StationId } from '@raillineage/parser/network.types';
import { RADIANS_PER_DEGREE } from '@raillineage/utils/geometry.constants';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { offsetKm } from '@raillineage/utils/geometry.utils';
import type { MapOptions } from 'maplibre-gl';
import type { StepAnimation } from '../steps/animation.service';
import type { ChaseTarget } from '../steps/animation.types';
import { OPENING_MAX_ZOOM, OPENING_SIDE_PADDING } from '../transitMap.constants';
import type { MapView, Padding } from '../transitMap.types';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  DRIFT_DEGREES_PER_SECOND,
  DRIFT_EASE_RATE,
  MIN_MOVE_MS,
  MIN_TURN_KM,
  TURN_RATE,
} from './camera.constants';
import type { CameraSettings, Chase, Drift } from './camera.types';

/**
 * Where the map opens: a view the app linked to, or the whole network, fitted clear of the title, the
 * playback bar and the panels laid over the map; a network with no track, and no view, where the map
 * itself opens.
 *
 * @param view - The view linked to, if any.
 * @param extent - The network's extent (`NetworkFacts.extent`); `null` for one with no track.
 * @param padding - The room the app's panels take up.
 * @param cover - The panels laid over the map's edges.
 * @returns The map's opening camera.
 */
export const openingOf = (
  view: MapView | undefined,
  extent: Bounds | null,
  padding: Padding,
  cover: Padding,
): Pick<MapOptions, 'center' | 'zoom' | 'bounds' | 'fitBoundsOptions'> => {
  if (view) return { center: view.center, zoom: view.zoom };
  if (!extent) return {};
  return {
    bounds: extent,
    // Clear of the title and playback bar; the sides stay narrow, as their panels are small until playback.
    fitBoundsOptions: {
      padding: {
        top: padding.top + cover.top,
        bottom: padding.bottom + cover.bottom,
        left: OPENING_SIDE_PADDING + cover.left,
        right: OPENING_SIDE_PADDING + cover.right,
      },
      maxZoom: OPENING_MAX_ZOOM,
    },
  };
};

/**
 * The way from one point to another.
 *
 * @param from - Where from.
 * @param to - Where to.
 * @returns Degrees clockwise from north; `null` when the two are about the same point.
 */
const bearingBetween = (from: LngLat, to: LngLat): number | null => {
  const [east, north] = offsetKm(from, to);
  return Math.hypot(east, north) < MIN_TURN_KM ? null : Math.atan2(east, north) / RADIANS_PER_DEGREE;
};

/**
 * Where the 3D camera rides from as the map tilts into 3D while a change grows: where it has grown to,
 * facing the rest of it.
 *
 * @param start - Where the change has grown to.
 * @param towards - Somewhere further along it.
 * @param bearing - The way the camera faces now, kept when the two are about the same point.
 * @returns Where to look from.
 */
export const chaseStartOf = (start: LngLat, towards: LngLat, bearing: number): Chase => ({ center: start, bearing: bearingBetween(start, towards) ?? bearing });

/**
 * The 3D camera's next frame, following a line as it grows: it sits where the line's path says, which
 * rounds its bends, and turns, slowly, to face the way the path goes on, so a sharp bend is taken in a
 * sweep, never a jolt.
 *
 * @param chase - Where it looks from now.
 * @param target - Where to look from this frame, and which way.
 * @param seconds - The time since the last frame.
 * @returns Where it looks from next.
 */
export const followOf = (chase: Chase, target: ChaseTarget, seconds: number): Chase => {
  const heading = bearingBetween(target.behind, target.ahead);
  if (heading === null) return { center: target.center, bearing: chase.bearing };
  // The shorter way round, so the camera never spins through a full turn.
  const turn = ((((heading - chase.bearing) % 360) + 540) % 360) - 180;
  return { center: target.center, bearing: chase.bearing + turn * (1 - Math.exp(-seconds * TURN_RATE)) };
};

/**
 * The 3D camera's next frame as it drifts: turned a little further round what it looks at, its speed
 * eased a little nearer the drift's own, so it starts from still without a jolt.
 *
 * @param drift - The way it faces, and how fast it turns now.
 * @param seconds - The time since the last frame.
 * @returns The way it faces next, and how fast it turns then.
 */
export const driftOf = (drift: Drift, seconds: number): Drift => {
  const speed = drift.speed + (DRIFT_DEGREES_PER_SECOND - drift.speed) * (1 - Math.exp(-seconds * DRIFT_EASE_RATE));
  return { bearing: drift.bearing + speed * seconds, speed };
};

/**
 * Whether the camera comes down to street level for a change, to ride along it as it is drawn: in 3D,
 * following, a stretch ridden as a train runs (`StepAnimation.ridden`). Any other is framed as on the
 * flat map, the view still tilted.
 *
 * @param seen - How the map is seen, and how its camera follows playback.
 * @param animation - The change's animation.
 * @returns Whether it flies down to where the change starts.
 */
export const ridesAlong = (seen: Pick<CameraSettings, 'viewMode' | 'camera'>, animation: Pick<StepAnimation, 'ridden'>): boolean =>
  seen.viewMode === '3d' && seen.camera === 'follow' && animation.ridden;

/**
 * The stations an overview frames a change with, beside what the change touches: those the map draws
 * before the change has its say (the facts' scene), one out of service for a spell among them.
 *
 * @param facts - The network.
 * @param cursor - The changes done before it.
 * @returns Their ids.
 */
export const overviewStationsOf = (facts: Pick<NetworkFacts, 'scene'>, cursor: number): Iterable<StationId> =>
  facts.scene({ cursor, stepping: false }).stations.keys();

/**
 * How long the camera's move to frame a change takes, ms: as long as asked, never a jolt.
 *
 * @param leastMs - The least it should take.
 * @returns At least `MIN_MOVE_MS`.
 */
export const framingMsOf = (leastMs: number): number => Math.max(MIN_MOVE_MS, leastMs);

/**
 * How long the 3D camera's flight to where a change starts takes, ms: the farther the longer, up to
 * `CHASE_FLIGHT_MAX_MS`, and the faster playback goes the quicker, never under a framing's.
 *
 * @param km - How far it flies.
 * @param speed - The playback's speed.
 * @param leastMs - The least the move should take.
 * @returns The flight's length.
 */
export const chaseFlightMsOf = (km: number, speed: number, leastMs: number): number =>
  Math.max(framingMsOf(leastMs), Math.min(CHASE_FLIGHT_MAX_MS, km * CHASE_FLIGHT_MS_PER_KM) / speed);
