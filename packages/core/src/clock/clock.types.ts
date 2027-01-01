import type { Moment, NetworkStats, Playhead } from '@raillineage/engine/facts.types';
import type { PlayTime } from '@raillineage/map/transitMap.types';

/**
 * Where a clock stands, as an app says it: its playhead, whether that is today and where the network
 * rests, whether a plan plays there or has, the moment it names, which the time bar shows, and the
 * network's size there.
 */
export type TimeState = Playhead & {
  /** It is today's place (`Playheads.isToday`). */
  atToday: boolean;
  /** It is where the network rests (`Playheads.rest`): today, or a plan built. */
  atRest: boolean;
  /** A plan's change plays there or has: from the camera's beat before the first on, which no playhead tells. */
  inPlan: boolean;
  /** The moment it names (`Playheads.moment`): a day, or how far through a plan's changes. */
  moment: Moment;
  /** The network's size there, as the facts count it: a change drawn in part, as far as it is drawn. */
  stats: NetworkStats;
};

/** How long a clock has held a change, its camera there, for the map's tiles: the change, by its place in the history, and seconds of real time. */
export type TileWait = { change: number; seconds: number };

/**
 * The clock an app plays the map with: the map draws the time it is given, and moves it never. Where
 * it stands, whether it plays, where that is said, the change playing, and how long it has held one
 * for the map's tiles.
 */
export type PlayClock = {
  /** Where it stands, as the map is given it (`MapProps.time`): a playhead where it jumps, seconds into the map's schedule where it plays on or skips. */
  at: PlayTime;
  /** Whether it plays. */
  playing: boolean;
  /** Where it stands, said: a new one only once it says something new. */
  time: TimeState;
  /** The change playing, by its place in the history, from its camera's beat on; `null` between changes. */
  step: number | null;
  /** How long it has held a change for the map's tiles; `null` for none yet. */
  waited: TileWait | null;
};

/**
 * A frame of a clock: how long it took, seconds of real time; how fast the clock plays, 1 at 1×; and,
 * where the app holds a change for the map's tiles as its camera arrives (the explorer's, never a
 * recording's, which waits for every frame to draw), whether the tiles in view are loaded.
 */
export type ClockFrame = { seconds: number; speed: number; tilesLoaded?: boolean };

/** Where a clock moved on to, and whether its play ended there: every change played, the clock run on to the end. */
export type ClockMove = { clock: PlayClock; ended: boolean };
