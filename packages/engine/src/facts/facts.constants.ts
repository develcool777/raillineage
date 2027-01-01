import type { ReachBand } from './facts.types';

/**
 * The bands a reach is coloured in, soonest first: each takes the stations reached within its
 * minutes and after the band before's. Warm as it gets farther, and clear on either theme.
 */
export const REACH_BANDS: ReachBand[] = [
  { upTo: 15, label: 'Under 15 min', color: '#21a179' },
  { upTo: 30, label: '15–30 min', color: '#8fbc3f' },
  { upTo: 45, label: '30–45 min', color: '#e9b22c' },
  { upTo: 60, label: '45–60 min', color: '#ec7a2f' },
  { upTo: null, label: 'Over an hour', color: '#d64550' },
];

/**
 * How many scenes a network's facts keep, the latest asked for: a change plays through three (the map
 * before it, as it has its say, and after it, the next one's before), each asked for again and again.
 */
export const SCENES_KEPT = 4;
