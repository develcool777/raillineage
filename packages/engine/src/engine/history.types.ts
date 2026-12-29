import type { LineId, StationId } from '@raillineage/parser/network.types';

/** What is open at a cursor. */
export type OpenNetwork = {
  /** Each station a line calls at, with those lines as they are drawn. */
  stations: Map<StationId, Set<LineId>>;
  /** The track open, by segment. */
  segments: Set<number>;
  /** The lines open, as they are drawn. */
  lines: Set<LineId>;
};
