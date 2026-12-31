import type { ChangeOnMap } from '@raillineage/engine/changeOnMap.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import type { MapView, Padding, ViewMode } from '../transitMap.types';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  DRIFT_DEGREES_PER_SECOND,
  DRIFT_EASE_RATE,
  EDGE_SLACK_PX,
  MIN_MOVE_MS,
  OPENING_SIDE_PADDING,
  STATION_CARD_ROOM,
  VIEW_3D_BEARING,
  VIEW_3D_ENTRY_ZOOM,
  VIEW_3D_PITCH,
  VIEW_TILT_MS,
  ZOOM_SLACK,
} from './camera.constants';
import type { CameraFacts, CameraFrame, CameraMove, CameraPose, CameraSetup, RideCourse } from './camera.types';
import { easedAt, easeOf, flightOf } from './flight.utils';
import { frontKmAt } from './growth.utils';
import { fitOf, pixelsBetween, screenOf } from './mercator.utils';
import { withTrack } from './ride.utils';
import type { StepTiming } from './schedule.types';

/**
 * What the camera frames for a change: the track opening, closing or away for a spell, the same stretch
 * as it goes and as it comes back, so the camera stays put from a spell to its return; the station; or
 * the track on the map of the lines changing colour. And the room kept beside it for the cards it writes
 * at the stations it is about.
 *
 * @param change - The change, as the map plays it (`NetworkFacts.changeOnMap`).
 * @param geometry - Where the network's track and stations are, by id.
 * @returns The points round it, and the room.
 */
export const framingOf = (change: ChangeOnMap, geometry: Pick<CameraFacts, 'coordinateOf' | 'trackOf'>): { points: LngLat[]; room: Partial<Padding> } => {
  const room = change.stationChanges.length > 0 ? STATION_CARD_ROOM : {};
  switch (change.kind) {
    case 'open':
    case 'resume':
    case 'close':
    case 'suspend': {
      return { points: change.stretch.segments.flatMap(part => geometry.trackOf(part.segment).coordinates), room };
    }
    case 'identity': {
      return { points: change.track.flatMap(segment => geometry.trackOf(segment).coordinates), room };
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend':
    case 'rename': {
      return { points: [geometry.coordinateOf(change.station)], room };
    }
  }
};

/**
 * A change's stretch as a camera rides along it while it is drawn, as a train runs: its way through,
 * its front running from where it grows, or a closure's back from its far end, stopping at each station.
 *
 * @param change - The change, as the map plays it.
 * @param timing - How it plays, as its schedule times it: which way its front runs, its stops and its pace.
 * @param geometry - Where the network's track runs, by id.
 * @returns The course; `null` for a change not ridden (`StepTiming.ridden`), or with no way through to follow.
 */
export const courseOf = (change: ChangeOnMap, timing: StepTiming, geometry: Pick<CameraFacts, 'trackOf'>): RideCourse | null => {
  if (!timing.ridden || !('stretch' in change) || change.stretch.path.length === 0) return null;
  const { stretch } = change;
  return {
    path: withTrack(stretch.path, geometry),
    backwards: timing.retracts,
    drawSeconds: timing.drawSeconds,
    frontAt: seconds => frontKmAt(seconds, timing, stretch.totalKm),
  };
};

/**
 * The stations an overview frames a change with, beside what the change touches: those the map draws
 * before the change has its say (the facts' scene), one out of service for a spell among them.
 *
 * @param facts - The network.
 * @param cursor - The changes done before it.
 * @returns Their ids.
 */
export const overviewStationsOf = (facts: Pick<CameraFacts, 'scene'>, cursor: number): Iterable<StationId> =>
  facts.scene({ cursor, stepping: false }).stations.keys();

/**
 * Whether the camera comes down to street level for a change, to ride along it as it is drawn: in 3D,
 * following, a stretch ridden as a train runs (`StepTiming.ridden`). Any other is framed as on the
 * flat map, the view still tilted.
 *
 * @param seen - How the map is seen, and how its camera follows playback.
 * @param timing - How the change plays.
 * @returns Whether it flies down to where the change starts.
 */
export const ridesAlong = (seen: Pick<CameraSetup, 'viewMode' | 'camera'>, timing: Pick<StepTiming, 'ridden'>): boolean =>
  seen.viewMode === '3d' && seen.camera === 'follow' && timing.ridden;

/**
 * Whether the camera drifts once nothing else moves it: in 3D, following, as the props say.
 *
 * @param setup - How the camera is set.
 * @returns Whether it drifts.
 */
export const driftsIn = (setup: Pick<CameraSetup, 'viewMode' | 'camera' | 'drift'>): boolean =>
  setup.viewMode === '3d' && setup.camera === 'follow' && setup.drift;

/**
 * The way the camera faces some real seconds into its drift: turned round what it looks at, its speed
 * eased up to the drift's own from still (`DRIFT_EASE_RATE`), so it never starts with a jolt.
 *
 * @param bearing - The way it faced as it came to rest.
 * @param seconds - Real seconds since.
 * @returns The way it faces.
 */
export const driftedBearing = (bearing: number, seconds: number): number =>
  bearing + DRIFT_DEGREES_PER_SECOND * (seconds - (1 - Math.exp(-DRIFT_EASE_RATE * seconds)) / DRIFT_EASE_RATE);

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

/**
 * The tilt every move keeps, as the map is seen: in 3D tilted, facing as it does; flat, facing north.
 *
 * @param pose - Where the camera is.
 * @param viewMode - How the map is seen.
 * @returns The bearing and pitch a move ends at.
 */
export const tiltOf = (pose: Pick<CameraPose, 'bearing'>, viewMode: ViewMode): Pick<CameraPose, 'bearing' | 'pitch'> =>
  viewMode === '3d' ? { bearing: pose.bearing, pitch: VIEW_3D_PITCH } : { bearing: 0, pitch: 0 };

/**
 * Where the camera is once the map is seen another way: into 3D, tilted, down to where the buildings
 * stand at least, a little from the side; flat, lying flat and facing north, where it is.
 *
 * @param pose - Where it is.
 * @param viewMode - How the map is now seen.
 * @returns Where it is then.
 */
export const seenAs = (pose: CameraPose, viewMode: ViewMode): CameraPose =>
  viewMode === '3d'
    ? { center: pose.center, zoom: Math.max(pose.zoom, VIEW_3D_ENTRY_ZOOM), bearing: VIEW_3D_BEARING, pitch: VIEW_3D_PITCH }
    : { center: pose.center, zoom: pose.zoom, bearing: 0, pitch: 0 };

/**
 * The camera's turn where it is as the map is seen another way (`seenAs`), eased as MapLibre eases.
 *
 * @param pose - Where it is.
 * @param viewMode - How the map is now seen.
 * @returns The turn.
 */
export const turnOf = (pose: CameraPose, viewMode: ViewMode): CameraMove => easeOf(pose, seenAs(pose, viewMode));

/**
 * The camera's flight to frame a box, keeping the view's tilt (`tiltOf`): as close as puts the box
 * inside the room the frame and the padding leave, up to a zoom, as MapLibre flies.
 *
 * @param pose - Where it sets off.
 * @param bounds - The box.
 * @param seen - How the map is seen, the room kept round the box, and the frame.
 * @param maxZoom - The closest it may go.
 * @returns The flight; `null` where the padding leaves no room to frame in.
 */
export const fittingOf = (pose: CameraPose, bounds: Bounds, seen: Pick<CameraSetup, 'viewMode' | 'padding' | 'frame'>, maxZoom: number): CameraMove | null => {
  const tilt = tiltOf(pose, seen.viewMode);
  const framing = fitOf(bounds, seen.frame, seen.padding, maxZoom, tilt.bearing);
  return framing && flightOf(pose, { ...framing, ...tilt }, null, seen.frame);
};

/**
 * The camera's move to a point, at least so close, keeping the view's tilt (`tiltOf`), eased as MapLibre
 * eases: to a station picked, or come down to at street level.
 *
 * @param pose - Where it sets off.
 * @param center - Where to.
 * @param minZoom - The farthest it stays.
 * @param viewMode - How the map is seen.
 * @returns The move.
 */
export const approachOf = (pose: CameraPose, center: LngLat, minZoom: number, viewMode: ViewMode): CameraMove =>
  easeOf(pose, { center, zoom: Math.max(pose.zoom, minZoom), ...tiltOf(pose, viewMode) });

/**
 * The room a map keeps as it first opens on a whole network: the app's at its top and its foot, clear of
 * its title and its playback bar; narrow at its sides, as their panels are small until playback; and the
 * panels laid over its edges.
 *
 * @param padding - The app's room.
 * @param cover - The panels laid over the map's edges.
 * @returns The room, pixels.
 */
export const openingPaddingOf = (padding: Padding, cover: Padding): Padding => ({
  top: padding.top + cover.top,
  bottom: padding.bottom + cover.bottom,
  left: OPENING_SIDE_PADDING + cover.left,
  right: OPENING_SIDE_PADDING + cover.right,
});

/**
 * How far the buildings stand some time into a rise as the map tilts into 3D, or a fall as it lies flat:
 * from where they stood to where they go, over the tilt's time (`VIEW_TILT_MS`), eased as the tilt is
 * (`easedAt`), so they are never there one frame and gone the next.
 *
 * @param from - How far they stood as it set off: 0 lying down, 1 standing.
 * @param to - How far they go.
 * @param elapsedMs - How long since it set off.
 * @returns How far they stand, 0 to 1.
 */
export const standingAfter = (from: number, to: number, elapsedMs: number): number => from + (to - from) * easedAt(elapsedMs / VIEW_TILT_MS);

/**
 * The room kept round what the camera frames: the app's, and room beyond it.
 *
 * @param padding - The app's room.
 * @param room - Room beyond it, pixels: for what is written beside what is framed.
 * @returns The padding.
 */
export const paddingWith = (padding: Padding, room: Partial<Padding>): Padding => ({
  top: padding.top + (room.top ?? 0),
  right: padding.right + (room.right ?? 0),
  bottom: padding.bottom + (room.bottom ?? 0),
  left: padding.left + (room.left ?? 0),
});

/**
 * Whether a camera is where it would frame something: its centre within a rounding of the framing's,
 * at about its zoom.
 *
 * @param pose - Where the camera is.
 * @param framing - Where a fit would put it.
 * @returns Whether a fit would leave it where it is.
 */
export const framesAt = (pose: CameraPose, framing: MapView): boolean =>
  pixelsBetween(pose.center, framing.center, pose.zoom) <= EDGE_SLACK_PX && Math.abs(pose.zoom - framing.zoom) < ZOOM_SLACK;

/**
 * Whether a camera already frames some points: each inside the frame, clear of the panels over it and
 * of the room kept round them, at about the zoom they would be framed at.
 *
 * @param pose - Where the camera is.
 * @param points - The points.
 * @param framing - Where a fit of them would put it.
 * @param frame - What it frames into.
 * @param padding - The room kept round them.
 * @returns Whether to leave it be.
 */
export const hasInView = (pose: CameraPose, points: readonly LngLat[], framing: MapView, frame: CameraFrame, padding: Padding): boolean => {
  const { cover, width, height } = frame;
  const [left, right, top, bottom] = [
    cover.left + padding.left,
    width - cover.right - padding.right,
    cover.top + padding.top,
    height - cover.bottom - padding.bottom,
  ];
  const inView = points.every(point => {
    const [x, y] = screenOf(point, pose, frame);
    return x >= left - EDGE_SLACK_PX && x <= right + EDGE_SLACK_PX && y >= top - EDGE_SLACK_PX && y <= bottom + EDGE_SLACK_PX;
  });
  return inView && Math.abs(pose.zoom - framing.zoom) < ZOOM_SLACK;
};

/**
 * The middle of a box.
 *
 * @param bounds - The box.
 * @returns Its middle.
 */
export const middleOf = ([[west, south], [east, north]]: Bounds): LngLat => [(west + east) / 2, (south + north) / 2];
