import type { NetworkFacts } from '@raillineage/engine/facts.service';

/** The phases of a playing step: the camera moves, the change animates, the result stays highlighted. */
export type Phase = 'pre' | 'draw' | 'hold';

/**
 * How a kind of change plays, on every map that plays it, the explorer's and a video's alike: ridden as
 * a train runs, its time its length's and stations' (`GROWTH_PACE`), or drawn in a fixed time; then
 * held, what changed still marked. Whatever it is, the camera goes to it and frames it as close as it
 * fits, down to street level; one ridden, in 3D, it rides along.
 */
export type ChangePlay = { ridden: true; holdSeconds: number } | { ridden: false; drawSeconds: number; holdSeconds: number };

/** How fast a new stretch grows: its time is its length and its stations, never squeezed or stretched. */
export type GrowthPace = {
  /** Km a second the growth front runs at between stations, at 1×. */
  kmPerSecond: number;
  /** Seconds at 1× it takes to speed up from a stop to that pace, and to brake from it into one. */
  rampSeconds: number;
  /** Seconds at 1× the front stops at each new station, for it to be seen opening. */
  stationSeconds: number;
};

/** One run of a growing stretch: from where the front left to where it next stops, or the end. */
export type GrowthMove = {
  fromKm: number;
  km: number;
  /** It ends at a new station, where the front waits. */
  stops: boolean;
};

/**
 * A change's step as its schedule times it, and as its step animation draws it: ridden or not, how long
 * it draws and is held, which way its front runs, and its run, as a train runs it, for one ridden.
 */
export type StepTiming = {
  /** It runs as a train does, so a camera can ride along it (`CHANGE_PLAYS`). */
  ridden: boolean;
  /** Its front runs back from its stretch's far end to the network that stays: a closure's, for good or for a spell. */
  retracts: boolean;
  /** Seconds at 1× it takes to draw. */
  drawSeconds: number;
  /** Seconds at 1× what changed stays marked afterwards. */
  holdSeconds: number;
  /** Where its front stops, km along the way it runs, in the order it gets to them (`stopsAlong`): a ridden stretch's alone. */
  stops: readonly number[];
  /** When its front gets to each stop, seconds at 1× into its drawing, where it then waits `pace.stationSeconds`. */
  arrivals: readonly number[];
  /** How fast its front runs, as the map is seen. */
  pace: GrowthPace;
};

/** What a schedule is made from: the dates the network's changes play on, the clock's range, and each change as it plays on the map. */
export type ScheduledFacts = Pick<NetworkFacts, 'range' | 'playheads' | 'changeOnMap'>;

/** The change playing at a time of its schedule. */
type StepPoint = {
  /** Its place in the history (`ChangeInfo.index`). */
  index: number;
  phase: Phase;
  /** Seconds at 1× the camera gets before it draws. */
  leadIn: number;
  /** How far through its drawing time it is, linear: 0 in its lead-in, 1 held. Each kind of step eases it as it draws. */
  progress: number;
  /** How far its highlight has faded: 0 → 1 over its hold. */
  holdProgress: number;
};

/** Where a play is at a time of its schedule. */
export type PlayPoint = {
  /** The changes done. */
  cursor: number;
  /** The clock, a UTC timestamp, to the millisecond. */
  clock: number;
  /** Seconds at 1× into what it is in: the change playing, its lead-in first, or the clock's run to the next. */
  elapsed: number;
  /** The change playing; `null` between two, the clock running to the next, or past the last. */
  step: StepPoint | null;
};

/** A change's step starting or ending as a play goes past it. */
export type Crossing = { type: 'stepStart' | 'stepEnd'; index: number };
