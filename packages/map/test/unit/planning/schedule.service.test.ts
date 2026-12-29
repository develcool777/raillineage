import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { toTimestamp, YEAR_MS } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { CAMERA_PRE_SECONDS } from '../../../src/planning/schedule.constants';
import { Schedule } from '../../../src/planning/schedule.service';
import type { Crossing } from '../../../src/planning/schedule.types';
import { clockSeconds, stepTimingOf } from '../../../src/planning/schedule.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });
const planned = () => NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });

describe('Schedule', () => {
  test("plays each change on its date, after the clock's run into it: the camera's beat, the change drawn, then held", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d');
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
    const schedule = new Schedule(facts, '2d');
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

  test('is where a playhead is: the clock on its date to the millisecond, or a change as far through its drawing', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d');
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
    const schedule = new Schedule(facts, '2d');
    expect(schedule.pointAt(-5)).toEqual(schedule.pointAt(0));
    expect(schedule.pointAt(0)).toMatchObject({ cursor: 0, clock: facts.range.start, step: null });
    expect(schedule.pointAt(schedule.length + 5)).toMatchObject({ cursor: facts.changes().length, clock: facts.range.end, step: null });
  });

  test("says each step a play starts and ends, in order, however the time is cut: a plan's back to back too", () => {
    const facts = planned();
    const schedule = new Schedule(facts, '2d');
    const whole = schedule.crossed(0, schedule.length);
    expect(whole).toEqual(
      facts.changes().flatMap(({ index }): Crossing[] => [
        { type: 'stepStart', index },
        { type: 'stepEnd', index },
      ]),
    );
    // Frames of any length, and cuts on every step's very start, its drawing's start and its end.
    const edges = facts.changes().flatMap(({ index }) => {
      const start = schedule.timeOf(facts.playheads.before(index));
      return [start, start + CAMERA_PRE_SECONDS, schedule.timeOf(facts.playheads.after(index + 1))];
    });
    const cuts = [1 / 60, 0.37, 2.5].map(frame =>
      Array.from({ length: Math.ceil(schedule.length / frame) + 1 }, (_, cut) => Math.min(cut * frame, schedule.length)),
    );
    for (const times of [...cuts, [0, ...edges, schedule.length]])
      expect(times.slice(1).flatMap((to, cut) => schedule.crossed(required(times[cut], 'the cut before'), to))).toEqual(whole);
  });

  test("skips to the next change as it starts to draw, from the clock's run or its date; from inside it, to its end; past the last, nowhere", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d');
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
    const plan = planned();
    const backToBack = new Schedule(plan, '2d');
    const [first, second] = plan.changes().filter(change => change.time === null);
    const between = backToBack.timeOf(plan.playheads.after(first!.index + 1));
    expect(backToBack.skipFrom(between)).toBe(backToBack.timeOf(plan.playheads.before(second!.index)) + CAMERA_PRE_SECONDS);
  });

  test("puts every later change off as long as a step's camera beat grows, the steps before it where they were", () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d');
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
    const schedule = new Schedule(facts, '2d');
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

  test('finds the first change whose step starts at a time or after it: from its start, that one; just past, the next', () => {
    const facts = asBuilt();
    const schedule = new Schedule(facts, '2d');
    const { start } = required(schedule.step(3) ?? undefined, 'change 3');
    expect([schedule.firstFrom(0), schedule.firstFrom(start), schedule.firstFrom(start + 0.001), schedule.firstFrom(schedule.length)]).toEqual([
      0,
      3,
      4,
      facts.changes().length,
    ]);
  });

  test('times the same play seen another way, each beat the camera said kept, a place on one as far through its phase or its run on the other', () => {
    const facts = asBuilt();
    const flat = new Schedule(facts, '2d');
    flat.setLeadIn(1, 0.4);
    const close = flat.seen('3d');
    expect([close.view, close.timing(1)]).toEqual(['3d', stepTimingOf(facts.changeOnMap(1), '3d')]);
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
