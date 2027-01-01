import type { StationId } from '@raillineage/parser/network.types';
import type { TrackSegment } from './engine.types';

// How a stretch grows, and a closed one retracts, as one front over its track: the engine's own, which
// the facts give the map as a change on it (`ChangeOnMap.stretch`).

/** How one segment of a growing stretch draws. */
export type SegmentPlan = {
  segment: TrackSegment;
  /** Draws from station A towards B (else from B towards A). */
  fromStationA: boolean;
  /** How far the growth front has travelled, km, when this segment starts drawing. */
  startKm: number;
};

/** How a stretch of new track grows. */
export type Growth = {
  plans: SegmentPlan[];
  /** How far the growth front travels in all. */
  totalKm: number;
  /**
   * Every station of the stretch in the order the front reaches it; `isNew` if it opens with it: not
   * on the map before, and a line of the stretch calls there once it plays (track only passing a
   * station that opens later is no new station).
   */
  reach: { station: StationId; km: number; isNew: boolean }[];
};
