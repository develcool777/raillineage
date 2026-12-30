import type { StationChange } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { StationLines } from './snapshot.types';

/** Everything the station layer needs for one frame: the moment shown, and the step playing at the play's time. */
export type StationFrame = {
  /** Stations on the map this frame and the lines serving them. */
  stations: Map<StationId, StationLines>;
  /** Stations drawn as interchanges: more than one line to be had there (`SceneStation.interchange`). */
  interchanges: ReadonlySet<StationId>;
  /** Stations only planned track reaches: drawn hollow. */
  planned: Set<StationId>;
  /** Stations opening in the playing step. */
  highlighted: Set<StationId>;
  /** Stations the step playing brings onto the map: each pops in, as long since it got there (`since`). One on the map under the step, out of service too, is not among them. */
  appearing: ReadonlySet<StationId>;
  /** Station → seconds at 1× since the step playing got to it (`StepDrawing.since`): its ring, new or closing, is timed by it. */
  since: ReadonlyMap<StationId, number>;
  /** Station → opacity while it closes. */
  fading: Map<StationId, number>;
  /** Station → how far out of service for a spell it is, 0..1: its dot hollow and its names dimmed as far. */
  outOfService: Map<StationId, number>;
  /** Stations the step playing puts out of service: ringed and named as closing ones, but staying. */
  suspending: Set<StationId>;
  /** Station → what it is, where not simply served, written under its names (`NetworkSnapshot.statuses`). */
  statuses: ReadonlyMap<StationId, string>;
  /** Stations gone for good, their dots grey: named in grey, under the rest. */
  gone: readonly StationId[];
  /** Station → what it does of its own in the playing step: written on its card. */
  changed: Map<StationId, StationChange>;
  /** Station → what its card says, as the app's text words its change (`MapText.change`). */
  cards: ReadonlyMap<StationId, string>;
  /** Opacity of new stations' labels: fades out at the end of their step. */
  newLabelOpacity: number;
};
