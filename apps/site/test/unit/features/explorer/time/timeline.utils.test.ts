import type { NamedChange } from '@raillineage/core/changes.types';
import { changeAt } from '@raillineage/core/testing/change';
import { describe, expect, test } from 'vitest';
import type { TimelineScale } from '~/features/explorer/time/timeline.types';
import { datedShare, momentAt, positionOf, thumbPosition, timelineLabels, timelineTicks } from '~/features/explorer/time/timeline.utils';

const START = Date.UTC(1900, 0, 1);
const END = Date.UTC(2000, 0, 1);
/** A hundred years, then a plan of four changes. */
const PLANNED: TimelineScale = { start: START, end: END, plannedCount: 4 };
const DATED: TimelineScale = { ...PLANNED, plannedCount: 0 };

const change = (index: number, time: number | null, kind: NamedChange['kind'] = 'open'): NamedChange =>
  changeAt(index, null, { time, kind, color: { light: '#ff0000', dark: '#ff0000' } });

describe('TimelineUtils', () => {
  describe('positionOf', () => {
    test('spreads the dates over the width, or what the plan zone leaves', () => {
      expect(positionOf(DATED, Date.UTC(1950, 0, 1))).toBeCloseTo(0.5, 2);
      expect(positionOf(PLANNED, END)).toBeCloseTo(0.84);
      expect(positionOf(PLANNED, Date.UTC(2100, 0, 1))).toBeCloseTo(0.84);
    });
  });

  describe('thumbPosition', () => {
    test("stands on the day, or in the plan zone as far through the plan's changes as it is, at its end the plan built", () => {
      expect(thumbPosition(PLANNED, { day: START })).toBe(0);
      expect(thumbPosition(PLANNED, { day: END })).toBeCloseTo(0.84);
      expect(thumbPosition(PLANNED, { day: null, partway: { done: 2, progress: 0 } })).toBeCloseTo(0.92);
      expect(thumbPosition(PLANNED, { day: null, partway: { done: 1, progress: 0.5 } })).toBeCloseTo(0.9);
      expect(thumbPosition(PLANNED, { day: null })).toBeCloseTo(1);
      expect(thumbPosition(DATED, { day: null })).toBe(1);
    });
  });

  describe('timelineTicks', () => {
    test('marks every change, stacking a year, each kind its look, planned ones in the zone', () => {
      const ticks = timelineTicks(PLANNED, [
        change(0, Date.UTC(1950, 2, 1)),
        change(1, Date.UTC(1950, 5, 1), 'close'),
        change(2, Date.UTC(1960, 0, 1), 'rename'),
        change(3, null),
      ]);
      expect(ticks.map(tick => tick.index)).toEqual([0, 1, 2, 3]);
      expect(ticks.map(tick => tick.level)).toEqual([0, 1, 0, 0]);
      expect(ticks.map(tick => tick.mark)).toEqual(['opening', 'closure', 'rename', 'opening']);
      expect(ticks[1]).toMatchObject({ label: '1950 · Red line · Opens: Change 1' });
      expect(ticks[3]).toMatchObject({ left: expect.closeTo(0.88), label: 'Plan · Red line · Opens: Change 3' });
    });
  });

  describe('timelineLabels', () => {
    test('writes the first year, round years between, and Today at the end, a place to go to', () => {
      expect(timelineLabels(DATED, 0.07).map(label => label.text)).toEqual(['1900', '1925', '1950', '1975', 'Today']);
      expect(timelineLabels(DATED, 0.07).at(-1)).toEqual({ text: 'Today', left: 1, place: 'today' });
      expect(timelineLabels(DATED, 0.07).filter(label => label.place === null)).toHaveLength(4);
    });

    test('writes fewer years on a narrower timeline, each clear of the labels beside it', () => {
      expect(timelineLabels(DATED, 0.3).map(label => label.text)).toEqual(['1900', '1950', 'Today']);
    });

    test("ends a plan's zone with Plan, the plan built, Today where the dates end", () => {
      expect(timelineLabels(PLANNED, 0.07).slice(-2)).toEqual([
        { text: 'Today', left: expect.closeTo(0.84), place: 'today' },
        { text: 'Plan', left: 1, place: 'end' },
      ]);
    });
  });

  describe('momentAt', () => {
    test('is a day, or in the plan zone the plan built to its nearest change, all of it at the end; past either end of the bar, that end', () => {
      expect(momentAt(DATED, 0.5)).toEqual({ day: Date.UTC(1950, 0, 1) });
      expect(momentAt(DATED, 0.5 + 0.2 / 36_524)).toEqual({ day: Date.UTC(1950, 0, 1) });
      expect(momentAt(PLANNED, datedShare(PLANNED) / 2)).toEqual({ day: Date.UTC(1950, 0, 1) });
      expect(momentAt(PLANNED, 0.84 + 0.04)).toEqual({ day: null, partway: { done: 1, progress: 0 } });
      expect(momentAt(PLANNED, 0.84 + 0.12)).toEqual({ day: null, partway: { done: 3, progress: 0 } });
      expect(momentAt(PLANNED, 1)).toEqual({ day: null });
      expect(momentAt(PLANNED, 0.845)).toEqual({ day: END });
      // A pointer dragged past the bar's ends.
      expect([momentAt(DATED, -0.2), momentAt(DATED, 1.2), momentAt(PLANNED, 1.2)]).toEqual([{ day: START }, { day: END }, { day: null }]);
    });
  });
});
