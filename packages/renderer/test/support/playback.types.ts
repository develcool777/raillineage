import type { NetworkEngine } from '@raillineage/network/engine.service';
import type { NetworkFacts } from '@raillineage/network/facts.service';
import type { NetworkFactsOptions } from '@raillineage/network/facts.types';
import type { Player } from '../../src/playback/player.service';
import type { ViewMode } from '../../src/transitMap.types';

/** A network's facts, its index and timeline, and a player, wired as the map wires them. */
export type Playback = { facts: NetworkFacts; index: NetworkEngine['index']; timeline: NetworkEngine['timeline']; player: Player };

/** What a playback is of: a plan built on the network and its lines hidden, as `TransitMap` is given them, and how the map is seen. */
export type PlaybackOptions = Pick<NetworkFactsOptions, 'plan' | 'hidden'> & { view?: ViewMode };

/** What playing a network at 1×, frame by frame as the map would, did. */
export type PlayedHistory = {
  /** The changes it had to play. */
  steps: number;
  /** The changes it started. */
  started: number;
  /** The changes done when it stopped. */
  cursor: number;
  /** Whether it stopped on its own, at its end, rather than being cut off. */
  ended: boolean;
  /** The most stations one of its frames drew highlighted. */
  mostHighlighted: number;
  /** The most stations one of its changes brings, as the facts say. */
  mostBrought: number;
};
