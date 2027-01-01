import type { ChangeInfo } from '@raillineage/engine/facts.types';
import type { PlannedStep } from '../planning/camera.types';
import type { StepAnimation } from '../steps/animation.service';
import type { MapProps } from '../transitMap.types';

/** What the player reads from the map's props: how fast it plays, and how the map is seen, which sets the pace a stretch grows at. */
export type PlayerSettings = Pick<MapProps, 'speed' | 'viewMode'>;

/** The step playing now. */
export type ActivePlayback = {
  /** The change it plays, as the facts give it (`NetworkFacts.changes`). */
  change: ChangeInfo;
  /** How it plays on the map. */
  animation: StepAnimation;
  /** Seconds into the step, at 1×. */
  elapsed: number;
  /** Seconds at 1× the camera gets before the change draws. */
  preSeconds: number;
};

/**
 * Plans the camera's move to a change as the play gets to its start (`CameraPlan.shoot`).
 *
 * @param step - The change's step, as its schedule has it.
 * @returns How long the change waits for the camera, seconds at 1× from its start.
 */
export type StepPlanner = (step: PlannedStep) => number;

/** What happened as the player moved on: a change's step started or ended, or the play reached its end. */
export type PlayerEvent = { type: 'stepStart' | 'stepEnd'; change: ChangeInfo } | { type: 'end' };

/** Where the map is, as its stations are named: the steps it shows made, the one playing included, and the clock. */
export type ShownAt = { cursor: number; time: number };
