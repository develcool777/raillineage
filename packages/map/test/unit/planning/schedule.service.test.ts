import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { toTimestamp, YEAR_MS, yearOf } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { CAMERA_PRE_SECONDS } from '../../../src/planning/schedule.constants';
import { Schedule } from '../../../src/planning/schedule.service';
import { clockSeconds, stepTimingOf } from '../../../src/planning/schedule.utils';
import { asScheduled } from '../../support/playback.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });
const withPlan = () => NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });

/**
 * The tiny network's schedule, its camera taking as long to get to every change, each change it is
 * asked to plan noted in turn.
 *
 * @param leadIn - How long the camera's move to each change takes, seconds at 1×.
 * @returns The facts, the schedule and the changes planned, by index.
 */
const plannedBy = (leadIn: number) => {
  const facts = asBuilt();
  const planned: number[] = [];
  const schedule = new Schedule(facts, '2d', step => {
    planned.push(step.index);
    return leadIn;
  });
  return { facts, planned, schedule };
};

describe('Schedule', () => {
  test("plays each change on its date, after the clock's run into it: the camera's beat, the change drawn, then held", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const seen = facts.changes().map(({ index }) => {
      const start = schedule.timeOf(facts.playheads.before(index));
      const end = schedule.timeOf(facts.playheads.after(index + 1));
      const { drawSeconds, holdSeconds } = stepTimingOf(facts.changeOnMap(index), '2d');
      const drawStart = start + CAMERA_PRE_SECONDS;
      // Drawn whole: as its hold starts.
      const holdStart = schedule.timeOf({ cursor: index, time: 0, progress: 1 });
      const places = [start, start + CAMERA_PRE_SECONDS / 2, drawStart, drawStart + drawSeconds / 2, holdStart, holdStart + holdSeconds / 2, end]
        .map(seconds => schedule.pointAt(seconds))
        .map(({ cursor, clock, step }) => [cursor, clock, step?.index, step?.phase, step?.progress, step?.holdProgress, step?.leadIn]);
      return [end - start - (CAMERA_PRE_SECONDS + drawSeconds + holdSeconds), ...places];
    });
    const beat = expect.closeTo(CAMERA_PRE_SECONDS, 9);
    expect(seen).toEqual(
      facts.changes().map(({ index }) => {
        const date = facts.playheads.dateOf(index);
        return [
          // As long as its beat, its drawing and its hold.
          expect.closeTo(0, 9),
          // On its date, nothing of it played yet.
          [index, date, undefined, undefined, undefined, undefined, undefined],
          [index, date, index, 'pre', 0, 0, beat],
          // Each phase from its very start.
          [index, date, index, 'draw', 0, 0, beat],
          [index, date, index, 'draw', expect.closeTo(0.5), 0, beat],
          [index, date, index, 'hold', 1, 0, beat],
          [index, date, index, 'hold', 1, expect.closeTo(0.5), beat],
          // Done, the clock setting off from its date.
          [index + 1, date, undefined, undefined, undefined, undefined, undefined],
        ];
      }),
    );
  });

  test("runs the clock from history's start into each date, then on to the end, as long as its years take", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const { playheads, range } = facts;
    const count = facts.changes().length;
    const dates = [range.start, ...facts.changes().map(({ index }) => playheads.dateOf(index)), range.end];
    // Each run from as one step ends (the play's start for the first) to the next one's start (the end for the last).
    const runs = dates.slice(1).map((_, run) => {
      const from = run === 0 ? 0 : schedule.timeOf(playheads.after(run));
      return (run === count ? schedule.length : schedule.timeOf(playheads.before(run))) - from;
    });
    expect(runs).toEqual(dates.slice(1).map((date, run) => expect.closeTo(clockSeconds((date - required(dates[run], 'the date before')) / YEAR_MS), 9)));
  });

  test('turns the clock to each new year in its runs, once each, after a time: the clock a year on from just before', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const turns = schedule.yearTurns(0);
    const yearAt = (time: number) => yearOf(schedule.pointAt(time).clock);
    const first = yearOf(facts.range.start);
    expect(turns.map(time => yearAt(time + 1e-6))).toEqual(Array.from({ length: yearOf(facts.range.end) - first }, (_, place) => first + 1 + place));
    for (const time of turns) expect(yearAt(time - 1e-6)).toBe(yearAt(time + 1e-6) - 1);
    expect(schedule.yearTurns(required(turns[10], 'an eleventh year'))).toEqual(turns.slice(11));
  });

  test("gives a change's times: as its step starts, its lead-in first, as it starts to draw, as it holds, and as it ends", () => {
    const schedule = new Schedule(asBuilt(), '2d', asScheduled);
    const { start, drawStart, holdStart, end } = schedule.timesOf(1);
    const phaseAt = (time: number) => schedule.pointAt(time).step;
    expect([phaseAt(start + 1e-6), phaseAt(drawStart + 1e-6), phaseAt(holdStart + 1e-6)]).toMatchObject([
      { index: 1, phase: 'pre' },
      { index: 1, phase: 'draw' },
      { index: 1, phase: 'hold' },
    ]);
    expect([phaseAt(start - 1e-6)?.index, phaseAt(end + 1e-6)?.index]).not.toContain(1);
  });

  test('is where a playhead is: the clock on its date to the millisecond, or a change as far through its drawing', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const { playheads } = facts;
    for (const playhead of [
      playheads.start(),
      playheads.on(toTimestamp('1905-01-01')),
      playheads.on(toTimestamp('1935-06-15')),
      playheads.today(),
      playheads.before(4),
    ]) {
      const point = schedule.pointAt(schedule.timeOf(playhead));
      expect([point.cursor, point.clock, point.step]).toEqual([playhead.cursor, playhead.time, null]);
    }
    const drawn = schedule.pointAt(schedule.timeOf(playheads.after(1, 0.3)));
    expect([drawn.cursor, drawn.step?.phase, drawn.step?.progress]).toEqual([1, 'draw', expect.closeTo(0.3, 9)]);
    // Drawn whole: as its hold starts.
    expect(schedule.pointAt(schedule.timeOf({ cursor: 1, time: 0, progress: 1 })).step).toMatchObject({ index: 1, phase: 'hold', holdProgress: 0 });
  });

  test("holds a time to the play: before it, history's start; past it, the end, everything played", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    expect(schedule.pointAt(-5)).toEqual(schedule.pointAt(0));
    expect(schedule.pointAt(0)).toMatchObject({ cursor: 0, clock: facts.range.start, step: null });
    expect(schedule.pointAt(schedule.length + 5)).toMatchObject({ cursor: facts.changes().length, clock: facts.range.end, step: null });
  });

  test("skips to the next change as it starts to draw, from the clock's run or its date; from inside it, to its end; past the last, nowhere", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const { playheads } = facts;
    const start = schedule.timeOf(playheads.before(1));
    const drawStart = start + CAMERA_PRE_SECONDS;
    const end = schedule.timeOf(playheads.after(2));
    expect([start - 0.5, start, start + 0.5, drawStart, end].map(seconds => schedule.skipFrom(seconds))).toEqual([
      drawStart,
      drawStart,
      end,
      end,
      schedule.timeOf(playheads.before(2)) + CAMERA_PRE_SECONDS,
    ]);
    expect(schedule.skipFrom(schedule.length - 0.5)).toBeNull();
    // A plan's changes back to back: from the end of one, the next as it starts to draw.
    const plan = withPlan();
    const backToBack = new Schedule(plan, '2d', asScheduled);
    const [first, second] = plan.changes().filter(change => change.time === null);
    const between = backToBack.timeOf(plan.playheads.after(first!.index + 1));
    expect(backToBack.skipFrom(between)).toBe(backToBack.timeOf(plan.playheads.before(second!.index)) + CAMERA_PRE_SECONDS);
  });

  test("puts every later change off as long as a step's camera beat grows, the steps before it where they were", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    const starts = () => facts.changes().map(({ index }) => schedule.timeOf(facts.playheads.before(index)));
    const was = starts();
    schedule.setLeadIn(3, CAMERA_PRE_SECONDS + 1.5);
    const shifts = starts().map((start, index) => start - required(was[index], `change ${index}'s start`));
    const [kept, later] = [shifts.slice(0, 4), shifts.slice(4)];
    expect(kept).toEqual([0, 0, 0, 0]);
    expect(later).toEqual(later.map(() => expect.closeTo(1.5, 9)));
    const start = schedule.timeOf(facts.playheads.before(3));
    const draws = start + CAMERA_PRE_SECONDS + 1.5 + schedule.timing(3).drawSeconds / 2;
    expect([schedule.pointAt(start + CAMERA_PRE_SECONDS + 1).step?.phase, schedule.pointAt(draws).step?.phase]).toEqual(['pre', 'draw']);
    expect(schedule.pointAt(start + 1).step?.leadIn).toBeCloseTo(CAMERA_PRE_SECONDS + 1.5, 9);
    expect(() => schedule.setLeadIn(99, 1)).toThrow("Missing change 99's lead-in");
  });

  test('gives a change its step as the camera plans it, its lead-in as set so far, and none past the last', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    schedule.setLeadIn(2, 0.4);
    const last = facts.changes().length - 1;
    expect([1, 2, last].map(index => schedule.step(index))).toEqual(
      [1, 2, last].map(index => ({
        index,
        start: schedule.timeOf(facts.playheads.before(index)),
        leadIn: index === 2 ? 0.4 : CAMERA_PRE_SECONDS,
        timing: schedule.timing(index),
      })),
    );
    expect(schedule.step(last + 1)).toBeNull();
  });

  test("plans each change's camera as the play gets to its start, once and in turn: from its very start on, never one already past", () => {
    const { planned, schedule } = plannedBy(2);
    const startOf = (index: number) => required(schedule.step(index) ?? undefined, `change ${index}`).start;
    const before = startOf(1);
    // Up to change 1's start, as far as the schedule had it: changes 0 planned, change 1 not, its start put off as much.
    expect(schedule.reach(0, before)).toBe(before);
    expect([planned, schedule.step(0)?.leadIn]).toEqual([[0], 2]);
    expect(startOf(1) - before).toBeCloseTo(2 - CAMERA_PRE_SECONDS, 9);
    // From its very start, it is planned; from past it, not again, and the next as the play gets to it.
    schedule.reach(startOf(1), startOf(1) + 0.1);
    schedule.reach(startOf(1) + 0.1, startOf(1) + 0.2);
    expect([planned, schedule.pointAt(startOf(1) + 1.9).step?.phase, schedule.pointAt(startOf(1) + 2.1).step?.phase]).toEqual([[0, 1], 'pre', 'draw']);
    schedule.reach(startOf(1) + 0.2, startOf(2) + 0.1);
    expect(planned).toEqual([0, 1, 2]);
  });

  test('plays to the same place however it is moved on: frame by frame, at any rate, or at once, each change planned as it gets there', () => {
    const placeAfter = (frame: number, seconds: number) => {
      const { schedule, planned } = plannedBy(1.5);
      let time = 0;
      for (let frames = Math.round(seconds / frame); frames > 0; frames--) time = schedule.reach(time, time + frame);
      return { point: schedule.pointAt(time), planned, time };
    };
    // Between two changes, in one's lead-in, one held, and between two again further on.
    for (const seconds of [6, 21, 30, 44]) {
      const [smooth, ...others] = [1 / 60, 1 / 20, 1 / 6, seconds].map(frame => placeAfter(frame, seconds));
      for (const other of others) {
        expect([other.point.cursor, other.point.step?.index, other.point.step?.phase, other.planned]).toEqual([
          smooth!.point.cursor,
          smooth!.point.step?.index,
          smooth!.point.step?.phase,
          smooth!.planned,
        ]);
        expect(other.time).toBeCloseTo(smooth!.time, 6);
        expect(Math.abs(other.point.clock - smooth!.point.clock)).toBeLessThanOrEqual(1);
      }
    }
  });

  test('plans every change one move goes past, in turn, the play as much longer as their moves take, and goes no further than its end', () => {
    const playedWith = (leadIn: number) => {
      const { facts, planned, schedule } = plannedBy(leadIn);
      const from = schedule.timeOf(facts.playheads.start());
      const to = schedule.reach(from, Infinity);
      return { planned, seconds: to - from, ended: to === schedule.length };
    };
    const indexes = asBuilt()
      .changes()
      .map(change => change.index);
    const [scheduled, slower] = [playedWith(CAMERA_PRE_SECONDS), playedWith(3)];
    expect([scheduled.planned, slower.planned, scheduled.ended, slower.ended]).toEqual([indexes, indexes, true, true]);
    expect(slower.seconds - scheduled.seconds).toBeCloseTo((3 - CAMERA_PRE_SECONDS) * indexes.length, 6);
  });

  test("skips to where the next change starts to draw: where the camera's move, planned as the skip gets to it, ends; none planned from inside one", () => {
    const { facts, planned, schedule } = plannedBy(2.5);
    const to = required(schedule.skipFrom(schedule.timeOf(facts.playheads.on(toTimestamp('1899-06-01')))) ?? undefined, 'the skip');
    expect([planned, schedule.pointAt(to).step]).toEqual([[0], expect.objectContaining({ index: 0, phase: 'draw', progress: 0 })]);
    expect(to - schedule.step(0)!.start).toBeCloseTo(2.5, 9);
    // From inside it, to its end: nothing more planned.
    expect(schedule.skipFrom(to + 0.1)).toBe(schedule.timeOf(facts.playheads.after(1)));
    expect(planned).toEqual([0]);
  });

  test('plans none of a change moved into past its start, and the next as the play gets to it', () => {
    const { facts, planned, schedule } = plannedBy(2);
    const inside = schedule.timeOf(facts.playheads.after(1, 0.25));
    schedule.reach(inside, inside + 0.1);
    expect([planned, schedule.pointAt(inside + 0.1).step?.phase]).toEqual([[], 'draw']);
    schedule.reach(inside + 0.1, schedule.step(2)!.start + 0.1);
    expect(planned).toEqual([2]);
  });

  test('is where a time the map is given is: seconds as they are, a playhead where it is; and says where in the history a time is', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d', asScheduled);
    expect([schedule.timeOf(12.5), schedule.timeOf(-1)]).toEqual([12.5, -1]);
    const drawn = schedule.timeOf(facts.playheads.after(1, 0.3));
    expect(schedule.playheadAt(drawn)).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: expect.closeTo(0.3, 9) });
    const between = schedule.timeOf(facts.playheads.on(toTimestamp('1935-06-15')));
    expect(schedule.playheadAt(between)).toEqual(facts.playheads.on(toTimestamp('1935-06-15')));
    // In a change's lead-in, nothing of it drawn: on its date, the changes before it done.
    expect(schedule.playheadAt(schedule.step(1)!.start + 0.5)).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: 0 });
  });

  test('times the same play seen another way, each beat the camera said kept, its camera planned as this one is, a place on one as far through its phase or its run on the other', () => {
    const facts = asBuilt();
    const flat = new Schedule(facts, '2d', asScheduled);
    flat.setLeadIn(1, 0.4);
    const close = flat.seen('3d');
    expect([close.view, close.timing(1)]).toEqual(['3d', stepTimingOf(facts.changeOnMap(1), '3d')]);
    // Played on, it plans as this one does.
    const { schedule: noted, planned } = plannedBy(2);
    noted.seen('3d').reach(0, 1);
    expect(planned).toEqual([0]);
    const start = close.timeOf(facts.playheads.before(1));
    expect([close.pointAt(start + 0.3).step?.phase, close.pointAt(start + 0.5).step?.phase]).toEqual(['pre', 'draw']);
    // Through the clock's run into change 1, its beat, its drawing and its hold.
    const flatStart = flat.timeOf(facts.playheads.before(1));
    const { drawSeconds, holdSeconds } = flat.timing(1);
    /**
     * A place on the flat play, and where it is on the close one.
     *
     * @param seconds - Seconds at 1× into the flat play.
     * @returns Both.
     */
    const pair = (seconds: number) => {
      const here = flat.pointAt(seconds);
      return { here, there: close.pointAt(close.timeAt(here)) };
    };
    const run = pair(flatStart - 1);
    const beat = pair(flatStart + 0.2);
    const drawn = pair(flatStart + 0.4 + drawSeconds * 0.3);
    const held = pair(flatStart + 0.4 + drawSeconds + holdSeconds * 0.6);
    for (const { here, there } of [run, beat, drawn, held])
      expect([there.cursor, there.clock, there.step?.phase]).toEqual([here.cursor, here.clock, here.step?.phase]);
    // As far into the clock's run and the camera's beat, which take as long seen either way; as far through the drawing and the hold, which do not.
    for (const { here, there } of [run, beat]) expect(there.elapsed).toBeCloseTo(here.elapsed, 9);
    for (const { here, there } of [drawn, held])
      expect([there.step?.progress, there.step?.holdProgress]).toEqual([expect.closeTo(here.step!.progress, 9), expect.closeTo(here.step!.holdProgress, 9)]);
  });
});
