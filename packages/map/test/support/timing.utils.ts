import { arrivalSeconds, growthSeconds } from '../../src/planning/growth.utils';
import type { GrowthPace, StepTiming } from '../../src/planning/schedule.types';

/**
 * A ridden stretch's timing, as its schedule times one (`stepTimingOf`), its front stopping where it
 * says: for a front, or a camera riding it, tried with no network to play it on.
 *
 * @param stops - Where along its run the front stops, km, in order.
 * @param totalKm - The stretch's length.
 * @param pace - The pace.
 * @returns The timing, its front growing from where the stretch starts.
 */
export const riddenTiming = (stops: readonly number[], totalKm: number, pace: GrowthPace): StepTiming => ({
  ridden: true,
  retracts: false,
  drawSeconds: growthSeconds(stops, totalKm, pace),
  holdSeconds: 1,
  stops,
  arrivals: arrivalSeconds(stops, totalKm, pace),
  pace,
});
