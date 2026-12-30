import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { NetworkFactsOptions } from '@raillineage/engine/facts.types';
import type { StepPlanner } from '../../src/planning/camera.types';
import type { PlayPosition } from '../../src/playback/position.service';
import type { ViewMode } from '../../src/transitMap.types';

/** A network's facts and where its play stands, wired as the map wires them, and how the map is seen. */
export type Playback = { facts: NetworkFacts; position: PlayPosition; view: ViewMode };

/**
 * What a playback is of: a plan built on the network and its lines hidden, as `TransitMap` is given
 * them; how the map is seen; and what plans each change's camera, one taking as long as the schedule
 * first has it unless given (`asScheduled`).
 */
export type PlaybackOptions = Pick<NetworkFactsOptions, 'plan' | 'hidden'> & { view?: ViewMode; planner?: StepPlanner };

/** What playing a network at 1× did, and what the map drew of each change. */
export type PlayedHistory = {
  /** The changes it had to play. */
  steps: number;
  /** The changes done when it stopped. */
  cursor: number;
  /** Whether it got to the end: every change played, and the clock run on to its end. */
  ended: boolean;
  /** The most stations it drew highlighted for one change, as the change is held. */
  mostHighlighted: number;
  /** The most stations one of its changes brings, as the facts say. */
  mostBrought: number;
  /** The least time, seconds at 1×, since a change got to one of its stations as its step ends (`StepDrawing.since`); none, infinite. */
  leastSinceAtEnd: number;
};
