import type { ReachBand } from './facts.types';

/**
 * The bands a reach is coloured in, soonest first: each takes the stations reached within its
 * minutes and after the band before's. Warm as it gets farther, and clear on either theme.
 */
export const REACH_BANDS: ReachBand[] = [
  { upTo: 15, color: '#21a179' },
  { upTo: 30, color: '#8fbc3f' },
  { upTo: 45, color: '#e9b22c' },
  { upTo: 60, color: '#ec7a2f' },
  { upTo: null, color: '#d64550' },
];

/**
 * How many scenes a network's facts keep, the latest asked for: a change plays through three (the map
 * before it, as it has its say, and after it, the next one's before), each asked for again and again.
 */
export const SCENES_KEPT = 4;
