import type { StationChange } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { StationLines } from './snapshot.types';

/** Everything the station layer needs for one frame. */
export type StationFrame = {
  /** Frame time, from `requestAnimationFrame`. */
  now: number;
  /** Stations on the map this frame and the lines serving them. */
  stations: Map<StationId, StationLines>;
  /** Stations with a transfer to another on the map: drawn as interchanges. */
  linked: Set<StationId>;
  /** Stations some of whose lines are away for a spell while the rest call: drawn as interchanges still. */
  partlyServed: ReadonlySet<StationId>;
  /** Stations only planned track reaches: drawn hollow. */
  planned: Set<StationId>;
  /** Stations opening in the playing step. */
  highlighted: Set<StationId>;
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
  /** Show every station at once, with no pop-in (after a jump in time, a toggle or a theme change). */
  instant: boolean;
  /** A step is playing: a station pulses at most once per step. */
  stepPlaying: boolean;
};
