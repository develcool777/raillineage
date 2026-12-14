import type { StepKind } from '@raillineage/network/facts.types';
import type { Padding, ViewMode } from '../transitMap.types';
import type { BaseNetwork, ChangePlay, GrowthPace } from './animation.types';

/**
 * How fast a stretch grows, or a closed one retracts, by how the map is seen: the same for every
 * stretch, however long and however many stations it opens or closes. From above, a city at a glance, it grows briskly; in 3D the camera
 * follows it at street level, where the same pace would cross the screen in a blink.
 */
export const GROWTH_PACE: Record<ViewMode, GrowthPace> = {
  '2d': { kmPerSecond: 2.5, rampSeconds: 0.3, stationSeconds: 0.3 },
  '3d': { kmPerSecond: 0.8, rampSeconds: 0.8, stationSeconds: 0.6 },
};

/** The network with no step asking anything of it, between changes or from a change that leaves it be. */
export const UNTOUCHED_BASE: BaseNetwork = { leavesOut: new Set(), makesRoom: new Set(), pausing: new Set(), blend: null };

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
  // A beat before the station pulses; then held, its new name over its old, so both can be read: for one
  // station, and longer for each more renamed that day (`RENAMED_STATION_SECONDS`).
  rename: { ridden: false, drawSeconds: 0.5, holdSeconds: 2.4 },
  // Lines' colours blend into their own.
  identity: { ridden: false, drawSeconds: 2.2, holdSeconds: 0.6 },
} as const satisfies Record<StepKind, ChangePlay>;

/**
 * Time a spell is held once it has started when its return is the very next change, seconds at 1×: its
 * caption says for how long, and the return follows at once, so the two read as one event.
 */
export const BRIEF_SPELL_HOLD_SECONDS = 0.6;

/** How much longer a day's renames are held for each station renamed after the first, seconds at 1×: time to read its name. */
export const RENAMED_STATION_SECONDS = 0.8;

/**
 * Room the camera keeps beside the stations a change is about, pixels: each one's card is written to
 * its right, centred on it, as wide as a long name and as tall as its four lines.
 */
export const STATION_CARD_ROOM: Partial<Padding> = { right: 280, top: 60, bottom: 60 };

/**
 * Following a growing line, the camera sits on its middle over this far either side of the front,
 * km: a sharp bend is rounded, never turned on the spot.
 */
export const CHASE_SMOOTHING_KM = 0.12;

/**
 * Following a growing line, the camera keeps the front's pace over this long either side of the
 * moment, seconds at 1×: the front stops at each station as a train does, and the camera glides
 * past it, at the pace the front keeps on the whole, never stopping and starting with it.
 */
export const CHASE_STEADY_SECONDS = 1.2;

/** How many moments the camera's steady pace is taken over (`CHASE_STEADY_SECONDS`): enough that it never steps. */
export const CHASE_STEADY_SAMPLES = 13;

/** Following a growing line, the camera faces from this far behind the front, km. */
export const CHASE_BEHIND_KM = 0.15;

/** Following a growing line, the camera faces to this far ahead of the front, km: it turns before a bend, not in it. */
export const CHASE_AHEAD_KM = 0.35;

/**
 * How much of a spell's hold its marks (pause badges, the day it is back) take to show, once its
 * colour has drained; and of its return's drawing, to go as it lights up again.
 */
export const PAUSE_MARKS_FADE = 0.5;
