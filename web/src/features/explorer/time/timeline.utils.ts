import type { NamedChange } from '@raillineage/core/changes.types';
import { changeHeadingOf } from '@raillineage/core/changes.utils';
import { lineColor } from '@raillineage/core/theme.utils';
import type { Moment } from '@raillineage/engine/facts.types';
import { dayOf, yearOf } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { PLAN_SHARE, MAX_TICK_LEVEL, TIMELINE_LABEL_YEARS } from '~/features/explorer/time/time.constants';
import type { TimelineLabel, TimelineScale, TimelineTick } from '~/features/explorer/time/timeline.types';
import { changeMarkOf } from '~/utils/changes.utils';

/**
 * The share of the width the dates take: all of it, or what the plan zone leaves.
 *
 * @param scale - The timeline's scale.
 * @returns A fraction.
 */
export const datedShare = (scale: TimelineScale): number => (scale.plannedCount > 0 ? 1 - PLAN_SHARE : 1);

/**
 * Where a date sits.
 *
 * @param scale - The timeline's scale.
 * @param time - A timestamp.
 * @returns A fraction of the width, clamped to the dates' share.
 */
export const positionOf = (scale: TimelineScale, time: number): number => {
  const span = Math.max(1, scale.end - scale.start);
  return Math.min(1, Math.max(0, (time - scale.start) / span)) * datedShare(scale);
};

/**
 * Where a plan built so far sits in the plan zone.
 *
 * @param scale - The timeline's scale, with a plan.
 * @param built - How many of its changes are built, one drawn in part as far as it is.
 * @returns A fraction of the width.
 */
const planPositionOf = (scale: TimelineScale, built: number): number => 1 - PLAN_SHARE + (PLAN_SHARE * built) / Math.max(1, scale.plannedCount);

/**
 * Where the thumb sits at a moment (`Playheads.moment`): on its day, or in the plan zone, as far
 * through the plan's changes as it is; at its right end, the plan built.
 *
 * @param scale - The timeline's scale.
 * @param moment - Where the map stands.
 * @returns A fraction of the width.
 */
export const thumbPosition = (scale: TimelineScale, moment: Moment): number => {
  if (moment.day !== null || scale.plannedCount === 0) return positionOf(scale, moment.day ?? scale.end);
  const { partway } = moment;
  return planPositionOf(scale, partway ? partway.done + partway.progress : scale.plannedCount);
};

/**
 * One mark per change: a dated one on its date, stacked over others of its year; a planned one
 * where the thumb stands once it is built, by its place among the plan's changes.
 *
 * @param scale - The timeline's scale.
 * @param changes - Every change, in timeline order.
 * @returns The marks.
 */
export const timelineTicks = (scale: TimelineScale, changes: NamedChange[]): TimelineTick[] => {
  const perYear = new Map<number, number>();
  let planned = 0;
  return changes.map(change => {
    if (change.time === null) {
      planned += 1;
      const left = planPositionOf(scale, planned);
      return {
        index: change.index,
        left,
        level: 0,
        color: lineColor(change.color),
        mark: changeMarkOf(change),
        label: `Plan · ${changeHeadingOf(change)}: ${change.title}`,
      };
    }
    const year = yearOf(change.time);
    const level = perYear.get(year) ?? 0;
    perYear.set(year, level + 1);
    return {
      index: change.index,
      left: positionOf(scale, change.time),
      level: Math.min(level, MAX_TICK_LEVEL),
      color: lineColor(change.color),
      mark: changeMarkOf(change),
      label: `${year} · ${changeHeadingOf(change)}: ${change.title}`,
    };
  });
};

/**
 * The years written under the timeline: the first, each round year between that keeps clear of the
 * labels beside it, and "Today" at the end of the dates; a plan's zone ends with "Plan". Today and the
 * plan are places to go to.
 *
 * @param scale - The timeline's scale.
 * @param gap - The least room between two labels' marks, as a fraction of the width: narrower, fewer years.
 * @returns The labels, left to right.
 */
export const timelineLabels = (scale: TimelineScale, gap: number): TimelineLabel[] => {
  const first = yearOf(scale.start);
  const last = yearOf(scale.end);
  const share = datedShare(scale);
  const labels: TimelineLabel[] = [{ text: String(first), left: 0, place: null }];
  for (let year = Math.ceil((first + 1) / TIMELINE_LABEL_YEARS) * TIMELINE_LABEL_YEARS; year < last; year += TIMELINE_LABEL_YEARS) {
    const left = positionOf(scale, Date.UTC(year, 0, 1));
    const previous = labels.at(-1)?.left ?? 0;
    if (left - previous >= gap && share - left >= gap) labels.push({ text: String(year), left, place: null });
  }
  labels.push({ text: 'Today', left: share, place: 'today' });
  if (scale.plannedCount > 0) labels.push({ text: 'Plan', left: 1, place: 'end' });
  return labels;
};

/**
 * The moment a point on the timeline stands for (`Playheads.atMoment`): a day, or in the plan zone the
 * plan built to the nearest of its changes, all of them at the right end.
 *
 * @param scale - The timeline's scale.
 * @param fraction - Where, as a fraction of the width.
 * @returns The moment to show.
 */
export const momentAt = (scale: TimelineScale, fraction: number): Moment => {
  const share = datedShare(scale);
  if (scale.plannedCount > 0 && fraction > share) {
    const built = Math.round(((fraction - share) / PLAN_SHARE) * scale.plannedCount);
    if (built >= scale.plannedCount) return { day: null };
    if (built > 0) return { day: null, partway: { done: built, progress: 0 } };
    return { day: dayOf(scale.end) };
  }
  return { day: dayOf(scale.start + (clamp(fraction, 0, share) / share) * (scale.end - scale.start)) };
};
