import { engineOf } from '@raillineage/engine/engine.utils';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { StepAnimation } from '../steps/animation.service';
import type { MapProps } from '../transitMap.types';
import { FREE_CAMERA_PRE_SECONDS } from './player.constants';
import { Player } from './player.service';

/**
 * A network's player as a map plays it: each change as the facts say it plays (`changeOnMap`), drawn
 * at the pace of the view the props say as it starts, at the speed they say.
 *
 * @param facts - The network.
 * @param props - The map's props, read each time.
 * @returns The player, at today.
 */
export const playerOf = (facts: NetworkFacts, props: () => Pick<MapProps, 'speed' | 'viewMode'>): Player => {
  return new Player(
    facts,
    engineOf(facts).timeline,
    step => new StepAnimation(facts.changeOnMap(step.index), { geometry: facts, view: props().viewMode }),
    props,
  );
};

/**
 * How long a change waits before it draws, at 1×, once the camera has said how long its move to it
 * takes: as long as the move, or, for a camera that does not move, just a beat.
 *
 * @param moveMs - The camera's move, ms: 0 for none.
 * @param speed - The playback's speed.
 * @returns The wait, seconds at 1× (`Player.retimeLeadIn`).
 */
export const leadInSeconds = (moveMs: number, speed: number): number => (moveMs === 0 ? FREE_CAMERA_PRE_SECONDS : (moveMs / 1000) * speed);
