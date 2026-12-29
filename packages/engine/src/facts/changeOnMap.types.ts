import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { StationChange } from './facts.types';

// A change as the map plays it, in facts: what it opens, closes or changes, by id, and how its front runs
// over its track. Nothing here imports the engine, as with every answer's shape.

/** One segment of a stretch as its front runs it: from which of its ends, how far the front has run as it gets there, and the lines on it. */
export type StretchSegment = {
  /** The segment's id. */
  segment: SegmentId;
  /** The front runs it from its station A to its station B; else from B to A. */
  fromStationA: boolean;
  /** How far the front has run when it gets to the segment, km. */
  startKm: number;
  /** The stretch's lines on it, as drawn, each once. */
  lines: readonly LineId[];
};

/** A station on a stretch, as its front gets there. */
export type StretchStation = {
  station: StationId;
  /** How far the front has run when it gets there, km. */
  km: number;
  /** The front stops there: a station the stretch opens, or takes off the map, where its lines call. */
  stop: boolean;
  /** The stretch's lines calling there as it plays, as drawn, each once: those it brings there, or takes. */
  lines: readonly LineId[];
};

/**
 * The stretch of track a change brings onto the map or takes off it, as one front: an opening's, or a
 * return's, as it grows out of the network; a closure's, or a suspension's, as it would grow from the
 * network that stays, which the map plays backwards, from its far end.
 */
export type ChangeStretch = {
  /** Its segments, each once. */
  segments: readonly StretchSegment[];
  /** How far the front runs in all, km. */
  totalKm: number;
  /** Its stations, in the order the front gets to them. */
  stations: readonly StretchStation[];
  /**
   * The one way through it a camera follows: from where it starts growing, segment after segment, each
   * on from where the one before ended, the longest there is; a branch off it grows beside it.
   */
  path: readonly StretchSegment[];
  /** Its track is a plan's: not where a plan only brings back track built before. */
  planned: boolean;
  /**
   * The transfers it links as its front reaches them, each once: from a station it brings a line to, to
   * one served or that it brings a line to too, the pair not linked before. A closure links none.
   */
  transfers: readonly (readonly [StationId, StationId])[];
};

/** What every change on the map has. */
type ChangeOnMapBase = {
  /** Its place in the history (`ChangeInfo.index`). */
  index: number;
  /** A spell's suspension or return whose other half is the very next change: the two play as one moment. */
  brief: boolean;
  /** What it does to each station it is about, for the map to say at it: a station's own change; none for a line's. */
  stationChanges: readonly StationChange[];
};

/**
 * A change as the map plays it (`NetworkFacts.changeOnMap`), in facts: a stretch of track opening or back,
 * closing or suspended, with how its front runs; a station opening or back, with the lines calling there
 * once it has played; a station closing, for good or for a spell, and whether another line still calls
 * there; a station renamed; or lines taking their own colour, with their track on the map. How long it
 * takes, what the camera does and what is drawn are the map's.
 */
export type ChangeOnMap = ChangeOnMapBase &
  (
    | { kind: 'open' | 'resume' | 'close' | 'suspend'; stretch: ChangeStretch }
    | { kind: 'infill' | 'stationResume'; station: StationId; lines: readonly LineId[] }
    | { kind: 'stationClose' | 'stationSuspend'; station: StationId; staysServed: boolean }
    | { kind: 'rename'; station: StationId }
    | { kind: 'identity'; track: readonly SegmentId[] }
  );
