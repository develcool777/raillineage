import type { StretchSegment } from '@raillineage/engine/changeOnMap.types';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { SegmentTrack } from '@raillineage/engine/geometry.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { MapProps, MapView, Padding } from '../transitMap.types';
import type { StepTiming } from './schedule.types';

/** Where the camera is: what it looks at and how close (`MapView`), which way it faces, and how far it is tilted. */
export type CameraPose = MapView & {
  /** The way it faces, degrees clockwise from north. */
  bearing: number;
  /** How far it is tilted from looking straight down, degrees. */
  pitch: number;
};

/** What the camera frames into: its size, and the panels laid over its edges, pixels, its centre the middle of the rest. */
export type CameraFrame = { width: number; height: number; cover: Padding };

/**
 * How the camera is set as it plans: how the map is seen and how its camera follows playback, whether
 * it drifts, the playback's speed (its moves, turns and drift take real time), the room kept round what
 * it frames, and the frame.
 */
export type CameraSetup = Pick<MapProps, 'viewMode' | 'camera' | 'drift' | 'speed' | 'padding'> & { frame: CameraFrame };

/**
 * A move of the camera from one pose to another: where it is a share of the way through its time, 0 as
 * it sets off, 1 where it ends, eased as MapLibre eases its moves.
 */
export type CameraMove = (share: number) => CameraPose;

/** One segment of a change's stretch, as the camera rides it and the map draws it: as the facts give it (`StretchSegment`), with its track. */
export type StretchTrack = StretchSegment & { track: SegmentTrack };

/** Where a camera following a growing line looks from, and the way it faces: from `behind` to `ahead`. */
export type ChaseTarget = { center: LngLat; behind: LngLat; ahead: LngLat };

/**
 * A stretch as a camera rides along it while it is drawn: the way it follows, whether its front runs
 * back from the far end (a closure's), how long it draws, seconds at 1×, and how far along its front is
 * some seconds into its drawing, km.
 */
export type RideCourse = {
  path: StretchTrack[];
  backwards: boolean;
  drawSeconds: number;
  frontAt: (seconds: number) => number;
};

/**
 * A ride along a stretch as it is drawn: its course, when it starts to draw, seconds at 1× into the play,
 * how far into its drawing the ride starts (0, or later where the view changed as it drew), and the way
 * the camera faces every `RIDE_STEP_SECONDS` from there.
 */
export type Ride = { course: RideCourse; drawStart: number; fromSeconds: number; bearings: readonly number[] };

/** What the camera plan asks of the network: each change as it plays on the map, where everything is, and what the map has on it before a change. */
export type CameraFacts = Pick<NetworkFacts, 'changeOnMap' | 'coordinateOf' | 'trackOf' | 'scene'>;

/** A change's step as the camera plans it, as it starts: its place in the history, when it starts, seconds at 1× into the play, its lead-in so far, and how it plays. */
export type PlannedStep = { index: number; start: number; leadIn: number; timing: StepTiming };

/**
 * Plans the camera's move to a change as the play gets to its start (`CameraPlan.shoot`): what a
 * schedule asks as it is played through (`Schedule.reach`).
 *
 * @param step - The change's step, as its schedule has it.
 * @returns How long the change waits for the camera, seconds at 1× from its start.
 */
export type StepPlanner = (step: PlannedStep) => number;

/**
 * The camera from a time on, as planned: its move first, if it has one, then its ride along a stretch
 * as it is drawn, if it rides one; then still where it rests, or drifting round what it looks at.
 */
export type CameraTake = {
  /** When it starts, seconds at 1× into the play. */
  from: number;
  /** The move, and how long it takes, seconds at 1×. */
  move: { path: CameraMove; seconds: number } | null;
  ride: Ride | null;
  /** Where it rests once moved and ridden, or where it stays. */
  rest: CameraPose;
  /** When it comes to rest, seconds at 1× into the play. */
  settles: number;
  /** It drifts once at rest. */
  drifts: boolean;
  /** The playback's speed it was planned at: a drift's pace is real time's. */
  speed: number;
};
