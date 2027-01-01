import type { BaseNetwork } from './animation.types';

/** The network with no step asking anything of it, between changes or from a change that leaves it be. */
export const UNTOUCHED_BASE: BaseNetwork = { stepping: false, blend: null };

/** The network under a step that has its say over it, its lines' colours as they are. */
export const STEPPING_BASE: BaseNetwork = { stepping: true, blend: null };

/**
 * How much of a spell's hold its marks (pause badges, the day it is back) take to show, once its
 * colour has drained; and of its return's drawing, to go as it lights up again.
 */
export const PAUSE_MARKS_FADE = 0.5;
