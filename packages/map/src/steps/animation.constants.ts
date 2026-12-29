import type { Padding } from '../transitMap.types';
import type { BaseNetwork } from './animation.types';

/** The network with no step asking anything of it, between changes or from a change that leaves it be. */
export const UNTOUCHED_BASE: BaseNetwork = { stepping: false, blend: null };

/** The network under a step that has its say over it, its lines' colours as they are. */
export const STEPPING_BASE: BaseNetwork = { stepping: true, blend: null };

/**
 * Room the camera keeps beside the stations a change is about, pixels: each one's card is written to
 * its right, centred on it, as wide as a name on one line at its widest (`text-max-width`), and as tall as a renamed station's
 * card, its old names over its new.
 */
export const STATION_CARD_ROOM: Partial<Padding> = { right: 440, top: 90, bottom: 90 };

/**
 * Following a growing line, the camera sits on its middle over this far either side of the front,
 * km: a sharp bend is rounded, never turned on the spot.
 */
export const CHASE_SMOOTHING_KM = 0.12;

/**
 * Following a growing line, the camera keeps the front's pace over this long either side of the
 * moment, seconds at 1×: the front stops at each station as a train does, and the camera glides
 * past it, at the pace the front keeps on the whole, never stopping and starting with it.
 */
export const CHASE_STEADY_SECONDS = 1.2;

/** How many moments the camera's steady pace is taken over (`CHASE_STEADY_SECONDS`): enough that it never steps. */
export const CHASE_STEADY_SAMPLES = 13;

/** Following a growing line, the camera faces from this far behind the front, km. */
export const CHASE_BEHIND_KM = 0.15;

/** Following a growing line, the camera faces to this far ahead of the front, km: it turns before a bend, not in it. */
export const CHASE_AHEAD_KM = 0.35;

/**
 * How much of a spell's hold its marks (pause badges, the day it is back) take to show, once its
 * colour has drained; and of its return's drawing, to go as it lights up again.
 */
export const PAUSE_MARKS_FADE = 0.5;
