import { emptyCollection } from '../layers/snapshot.utils';
import type { BaseNetwork, StepDrawing } from './animation.types';

/**
 * A drawing with nothing in it, for a frame to fill.
 *
 * @returns An empty step drawing.
 */
export const emptyDrawing = (): StepDrawing => ({
  lines: emptyCollection(),
  growing: emptyCollection(),
  highlight: 0,
  marks: 1,
  heads: emptyCollection(),
  reached: new Map(),
  highlighted: new Set(),
  since: new Map(),
  fading: new Map(),
  outOfService: new Map(),
  changed: new Map(),
  links: emptyCollection(),
  linked: new Set(),
});

/**
 * Whether a step asks the same of the network under it: a frame then has nothing to build again.
 *
 * @param first - One answer.
 * @param second - The other.
 * @returns True if they say the same.
 */
export const sameBase = (first: BaseNetwork, second: BaseNetwork): boolean => first.stepping === second.stepping && first.blend === second.blend;
