import type { LineId, Network, Segment, StationId } from '../format/network.types';

/** What one section of a plan builds. */
export type BuiltSection = {
  line: LineId;
  /** The segments the line runs over from this section on, by position in the built network's `segments`. */
  segments: number[];
  /** New stations it stands on track the line already ran over: they open on the line with it. */
  infills: StationId[];
  /** What a video says as it plays (`PlanSection.says`); `null` for nothing. */
  says: string | null;
};

/** A plan built on its network: the track it needs, and what each section opens, in order. Undated. */
export type BuiltPlan = {
  /**
   * The network with the plan's lines, stations and transfers, and its track: split where a new
   * station stands on it, new where there was none. The plan's lines are not on its segments:
   * `sections` say where they run. Without its plans.
   */
  network: Network;
  sections: BuiltSection[];
  /** How much new track it lays, km: a split keeps the track it divides, so it counts for nothing. */
  laidKm: number;
};

/** A section being built: its line, the segments it puts the line on, its infill stations, and what a video says as it plays. */
export type SectionWorks = { line: LineId; segments: Segment[]; infills: StationId[]; says: string | null };

/** A way a track runs, as a step of 1 km: east, then north. */
export type Heading = [number, number];
