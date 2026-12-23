import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { LineSegment, StationRename, Step } from './engine.types';

/** A step of one kind before the timeline numbers it: spread over a union, each kind its own. */
type DraftOf<Kind> = Kind extends Step ? Omit<Kind, 'index' | 'planned' | 'says'> : never;

/** A step before the timeline numbers it, marks it planned by its time, and gives it what a plan says of it. */
export type StepDraft = DraftOf<Step>;

/** A line at a station on a day: it opens, or closes, there. */
type StationLine = { station: StationId; line: LineId };

/** What a line is drawn as at a cursor: its own id or an alias's. `previousId` is set mid-way through an identity change. */
export type LineIdentity = { id: LineId; previousId?: LineId };

/** Everything that happens on one date, before it is cut into steps. */
export type DayChanges = {
  opens: LineSegment[];
  closes: LineSegment[];
  /** Stations opening on a line for the first time. */
  infills: StationLine[];
  /** Stations opening again on a line after a spell closed, since its start. */
  stationResumes: (StationLine & { since: number })[];
  /** Stations closing on a line for good. */
  stationCloses: StationLine[];
  /** Stations closing on a line for a spell, until its end (`Infinity` while nobody has said). */
  stationSuspends: (StationLine & { until: number })[];
  renames: StationRename[];
  identities: { line: LineId; text: string }[];
};

/** The step at which a line stops being drawn as `as`. */
export type AliasEnd = { step: number; as: LineId };
