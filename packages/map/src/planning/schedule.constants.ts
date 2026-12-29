import type { StepKind } from '@raillineage/engine/facts.types';
import type { ViewMode } from '../transitMap.types';
import type { ChangePlay, GrowthPace } from './schedule.types';

/** Years per second while nothing happens for a while. */
export const FAST_YEARS_PER_SECOND = 4;

/** Years per second at the slowest, the last stretch before a change; the clock eases down to it from the fast speed. */
export const SLOW_YEARS_PER_SECOND = 1.2;

/**
 * Seconds at 1× a change waits before it draws, until its camera's move to it is planned (`Schedule.setLeadIn`);
 * and the least that move takes, at 1×, never a jolt (`MIN_MOVE_MS` at any speed).
 */
export const CAMERA_PRE_SECONDS = 1;

/**
 * How fast a stretch grows, or a closed one retracts, by how the map is seen: the same for every
 * stretch, however long and however many stations it opens or closes. From above, a city at a glance, it grows briskly; in 3D the camera
 * follows it at street level, where the same pace would cross the screen in a blink.
 */
export const GROWTH_PACE: Record<ViewMode, GrowthPace> = {
  '2d': { kmPerSecond: 2.5, rampSeconds: 0.3, stationSeconds: 0.3 },
  '3d': { kmPerSecond: 0.8, rampSeconds: 0.8, stationSeconds: 0.6 },
};

/** The shortest any change takes to draw, seconds at 1×: only for one with nothing to draw. */
export const MIN_DRAW_SECONDS = 0.2;

/**
 * How each kind of change plays, seconds at 1×: the one place it is said, for every map that plays one.
 * A stretch opening or closing for good is ridden as a train runs, its time its length's and stations'
 * (`GROWTH_PACE`); a spell's stretch, suspended or back, is swept along at once, however long; any
 * other change is in place.
 */
export const CHANGE_PLAYS = {
  // A stretch grows as a train runs, then held, its new stations highlighted.
  open: { ridden: true, holdSeconds: 1.2 },
  // A stretch retracts as a train runs, then held, its stations' names still up.
  close: { ridden: true, holdSeconds: 1.4 },
  // A stretch back after a spell: its faded track lights up along it in one sweep, its marks going, then held, its stations marked as an opening's.
  resume: { ridden: false, drawSeconds: 1.2, holdSeconds: 1.2 },
  // A stretch suspended for a spell: its colour drains along it to its faded own, which stays until it is back, its marks showing as it holds.
  suspend: { ridden: false, drawSeconds: 1, holdSeconds: 1.4 },
  // A station appears on a line already running through it, its card saying it opens.
  infill: { ridden: false, drawSeconds: 0.8, holdSeconds: 1.2 },
  // A station appears again after a spell, its card saying how long it was closed.
  stationResume: { ridden: false, drawSeconds: 0.8, holdSeconds: 1.2 },
  // A station fades as its lines stop calling; then held, its card saying it closes.
  stationClose: { ridden: false, drawSeconds: 1, holdSeconds: 1.6 },
  // A station fades for a spell; then held, its card saying until when.
  stationSuspend: { ridden: false, drawSeconds: 1, holdSeconds: 1.6 },
  // A beat before the station pulses; then held, its new name over its old, struck through, so both can be read.
  rename: { ridden: false, drawSeconds: 0.5, holdSeconds: 2.4 },
  // Lines' colours blend into their own.
  identity: { ridden: false, drawSeconds: 2.2, holdSeconds: 0.6 },
} as const satisfies Record<StepKind, ChangePlay>;

/**
 * Time a spell is held once it has started when its return is the very next change, seconds at 1×: its
 * caption says for how long, and the return follows at once, so the two read as one event.
 */
export const BRIEF_SPELL_HOLD_SECONDS = 0.6;
