import type { ChangeOnMap } from '@raillineage/engine/changeOnMap.types';
import type { Playhead } from '@raillineage/engine/facts.types';
import type { ViewMode } from '../transitMap.types';
import { growthSeconds, stopsAlong } from './growth.utils';
import { BRIEF_SPELL_HOLD_SECONDS, CHANGE_PLAYS, FAST_YEARS_PER_SECOND, GROWTH_PACE, MIN_DRAW_SECONDS, SLOW_YEARS_PER_SECOND } from './schedule.constants';
import type { ChangePlay, PlayPoint, StepTiming } from './schedule.types';

/** Seconds at 1× the clock eases over from its fastest to its slowest, as many years a second as are left. */
const EASING_SECONDS = Math.log(FAST_YEARS_PER_SECOND / SLOW_YEARS_PER_SECOND);

/**
 * How long the clock takes to run the last years into a change's date, seconds at 1×: as many years a
 * second as are left, between the two speeds, so it runs fast through quiet years and slows steadily
 * into the date, never with a jolt. At the fastest until 4 years are left, then easing down, then the
 * last 1.2 years at the slowest, a second.
 *
 * @param years - The years left to the date.
 * @returns The seconds.
 */
export const clockSeconds = (years: number): number => {
  if (years <= SLOW_YEARS_PER_SECOND) return years / SLOW_YEARS_PER_SECOND;
  const easing = Math.log(Math.min(years, FAST_YEARS_PER_SECOND) / SLOW_YEARS_PER_SECOND);
  return 1 + easing + Math.max(0, years - FAST_YEARS_PER_SECOND) / FAST_YEARS_PER_SECOND;
};

/**
 * How many years the clock runs in its last seconds into a change's date: `clockSeconds` the other way.
 *
 * @param seconds - The seconds at 1× left to the date.
 * @returns The years left to it.
 */
export const clockYears = (seconds: number): number => {
  if (seconds <= 1) return Math.max(0, seconds) * SLOW_YEARS_PER_SECOND;
  if (seconds <= 1 + EASING_SECONDS) return SLOW_YEARS_PER_SECOND * Math.exp(seconds - 1);
  return FAST_YEARS_PER_SECOND * (seconds - EASING_SECONDS);
};

/**
 * Where in the history a place on a play is: the changes done, the clock, and how far the change playing
 * has been drawn (none while the camera gets there, all of it as it holds).
 *
 * @param point - The place.
 * @returns Its playhead.
 */
export const playheadOf = (point: PlayPoint): Playhead => ({ cursor: point.cursor, time: point.clock, progress: point.step?.progress ?? 0 });

/**
 * How a change's step plays, as the map is seen: its kind's play (`CHANGE_PLAYS`), a stretch opening or
 * closing for good taking its length's and stations' time at the view's pace (`GROWTH_PACE`), its front
 * stopping at each station it opens or takes off the map; a closure's front, for good or for a spell,
 * running back from the stretch's far end; a spell whose return is the very next change held only for
 * its caption to be read, the return following at once.
 *
 * @param change - The change, as the map plays it (`NetworkFacts.changeOnMap`).
 * @param view - How the map is seen: a stretch grows more slowly followed up close in 3D.
 * @returns Its timing.
 */
export const stepTimingOf = (change: ChangeOnMap, view: ViewMode): StepTiming => {
  const play: ChangePlay = CHANGE_PLAYS[change.kind];
  const pace = GROWTH_PACE[view];
  const brief = (change.kind === 'suspend' || change.kind === 'stationSuspend') && change.brief;
  const holdSeconds = brief ? BRIEF_SPELL_HOLD_SECONDS : play.holdSeconds;
  const retracts = change.kind === 'close' || change.kind === 'suspend';
  if (!play.ridden) return { ridden: false, retracts, drawSeconds: play.drawSeconds, holdSeconds, stops: [], pace };
  const stretch = 'stretch' in change ? change.stretch : null;
  const totalKm = stretch?.totalKm ?? 0;
  const stops = stretch ? stopsAlong(stretch, retracts) : [];
  const drawSeconds = Math.max(MIN_DRAW_SECONDS, growthSeconds(stops, totalKm, pace));
  return { ridden: true, retracts, drawSeconds, holdSeconds, stops, pace };
};
