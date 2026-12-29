import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { TrackSegment } from './engine.types';

/** What is open at a cursor. */
export type OpenNetwork = {
  /** Each station a line calls at, with those lines as they are drawn. */
  stations: Map<StationId, Set<LineId>>;
  /** The track open. */
  segments: Set<TrackSegment>;
  /** The lines open, as they are drawn. */
  lines: Set<LineId>;
};
