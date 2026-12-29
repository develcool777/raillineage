import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { NetworkFactsOptions } from '@raillineage/engine/facts.types';
import type { Player } from '../../src/playback/player.service';
import type { ViewMode } from '../../src/transitMap.types';

/** A network's facts and a player, wired as the map wires them. */
export type Playback = { facts: NetworkFacts; player: Player };

/** What a playback is of: a plan built on the network and its lines hidden, as `TransitMap` is given them, and how the map is seen. */
export type PlaybackOptions = Pick<NetworkFactsOptions, 'plan' | 'hidden'> & { view?: ViewMode };

/** What playing a network at 1× did, and what the map drew of each change. */
export type PlayedHistory = {
  /** The changes it had to play. */
  steps: number;
  /** The changes it started. */
  started: number;
  /** The changes done when it stopped. */
  cursor: number;
  /** Whether it stopped on its own, at its end. */
  ended: boolean;
  /** The most stations it drew highlighted for one change, as the change is held. */
  mostHighlighted: number;
  /** The most stations one of its changes brings, as the facts say. */
  mostBrought: number;
};
