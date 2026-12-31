import type { Playhead } from '@raillineage/engine/facts.types';
import { countWhile } from '@raillineage/utils/collection.utils';
import { YEAR_MS, yearOf } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import type { PlayTime, ViewMode } from '../transitMap.types';
import type { PlannedStep, StepPlanner } from './camera.types';
import { CAMERA_PRE_SECONDS } from './schedule.constants';
import type { PlayPoint, ScheduledFacts, StepTimes, StepTiming } from './schedule.types';
import { clockSeconds, clockYears, playheadOf, stepTimingOf } from './schedule.utils';

/**
 * A play's times, seconds at 1× from its history's first date: each change's step on its date (the
 * camera's lead-in, the change drawn, then held), the next on the same day starting as it ends, and the
 * clock's run from each date into the next, and on to the end (`clockSeconds`). Closed-form: where a
 * play is at a time is worked out at once, however it got there, as is where a playhead is on it. A
 * step's start and end are between two changes: at its start the clock is on its date, nothing of it
 * played; at its end it is done. A lead-in is the camera's move to the change, planned as the play
 * gets to its start (its `StepPlanner`, `CameraPlan.shoot`), as whatever plays it moves on through it
 * (`reach`, `skipFrom`): a beat until then, every step after it moving on as much, so once every move
 * is planned the play's length is its whole. What a time already played through comes to stays as it
 * was: a step's lead-in is planned from its start on.
 */
export class Schedule {
  /** How the map is seen: a stretch grows more slowly followed up close in 3D. */
  public readonly view: ViewMode;
  /** The network: the dates its changes play on, the clock's range, each change as it plays on the map. */
  private readonly facts: ScheduledFacts;
  /** Plans each change's camera as the play gets to its start, saying how long the change waits for it. */
  private readonly planner: StepPlanner;
  /** The date each change plays on. */
  private readonly dates: readonly number[];
  /** How each change's step plays. */
  private readonly timings: readonly StepTiming[];
  /** Seconds at 1× the camera gets before each change draws. */
  private readonly leadIns: number[];
  /** Seconds at 1× the clock runs into each change's date, from the one before (the first from history's start), and last on to the end. */
  private readonly runs: readonly number[];
  /** When each change's step starts: the clock on its date. */
  private readonly starts: number[] = [];
  /** When each change's step ends, held whole. */
  private readonly ends: number[] = [];

  /**
   * @param facts - The network.
   * @param view - How the map is seen.
   * @param planner - Plans each change's camera as the play gets to its start (`CameraPlan.shoot`).
   * @param leadIns - The camera's lead-ins said so far, by change; a beat for each other.
   */
  public constructor(facts: ScheduledFacts, view: ViewMode, planner: StepPlanner, leadIns: readonly number[] = []) {
    const { range, playheads } = facts;
    this.facts = facts;
    this.view = view;
    this.planner = planner;
    this.dates = Array.from({ length: playheads.end().cursor }, (_, index) => playheads.dateOf(index));
    this.timings = this.dates.map((_, index) => stepTimingOf(facts.changeOnMap(index), view));
    this.leadIns = this.dates.map((_, index) => leadIns[index] ?? CAMERA_PRE_SECONDS);
    this.runs = [...this.dates, range.end].map((to, run) => clockSeconds((to - this.runFrom(run)) / YEAR_MS));
    this.retime(0);
  }

  /** How long the play takes: every change played, and the clock run on to the end. */
  public get length(): number {
    return this.runStart(this.dates.length) + this.runSeconds(this.dates.length);
  }

  /**
   * Where the play is at a time: the change playing, how far through its phase; or the clock on its run
   * into the next change's date, or on to the end.
   *
   * @param seconds - Seconds at 1× into the play; held to it.
   * @returns Where it is.
   */
  public pointAt(seconds: number): PlayPoint {
    const time = clamp(seconds, 0, this.length);
    const started = countWhile(this.starts, start => start < time);
    const last = started - 1;
    const end = this.ends[last];
    if (end !== undefined && time < end) return this.inStep(last, time);
    return { cursor: started, clock: this.clockOn(started, time), elapsed: time - this.runStart(started), step: null };
  }

  /**
   * Where a time the map is given (`MapProps.time`) is on the play: seconds as they are; a playhead held
   * to the history (`Playheads.hold`), a change drawn in part as far through its drawing, drawn whole as
   * its hold starts, else the clock as far into its run as its date, on the next change's date just
   * before it starts.
   *
   * @param time - Seconds at 1× into the play, or where in the history.
   * @returns Seconds at 1× into the play.
   */
  public timeOf(time: PlayTime): number {
    if (typeof time === 'number') return time;
    const { cursor, time: clock, progress } = this.facts.playheads.hold(time);
    if (progress > 0) return this.timesOf(cursor).drawStart + progress * this.timing(cursor).drawSeconds;
    return this.runStart(cursor) + (this.runSeconds(cursor) - clockSeconds((this.runTo(cursor) - clock) / YEAR_MS));
  }

  /**
   * Where in the history the play is at a time (`playheadOf`).
   *
   * @param seconds - Seconds at 1× into the play; held to it.
   * @returns The playhead.
   */
  public playheadAt(seconds: number): Playhead {
    return playheadOf(this.pointAt(seconds));
  }

  /**
   * Where a place on this play, scheduled another way (seen in another view), is on this one: the change
   * playing as far through its phase, its lead-in the same; or the clock as far into its run.
   *
   * @param point - The place, on the other schedule.
   * @returns Seconds at 1× into the play.
   */
  public timeAt(point: PlayPoint): number {
    const { step } = point;
    if (!step) return this.runStart(point.cursor) + Math.min(point.elapsed, this.runSeconds(point.cursor));
    const { start, drawStart, holdStart } = this.timesOf(step.index);
    const { drawSeconds, holdSeconds } = this.timing(step.index);
    if (step.phase === 'pre') return start + point.elapsed;
    return step.phase === 'draw' ? drawStart + step.progress * drawSeconds : holdStart + step.holdProgress * holdSeconds;
  }

  /**
   * The same play seen another way, a stretch growing at that view's pace, each change's lead-in kept, its
   * camera planned as this one's is.
   *
   * @param view - How the map is seen.
   * @returns Its schedule.
   */
  public seen(view: ViewMode): Schedule {
    return new Schedule(this.facts, view, this.planner, this.leadIns);
  }

  /**
   * How a change's step plays.
   *
   * @param index - The change's place in the history.
   * @returns Its timing.
   */
  public timing(index: number): StepTiming {
    return required(this.timings[index], `change ${index}'s timing`);
  }

  /**
   * A change's step as the camera plans it: when it starts, its lead-in so far, and how it plays.
   *
   * @param index - The change's place in the history.
   * @returns The step; `null` past the last.
   */
  public step(index: number): PlannedStep | null {
    const start = this.starts[index];
    if (start === undefined) return null;
    return { index, start, leadIn: required(this.leadIns[index], `change ${index}'s lead-in`), timing: this.timing(index) };
  }

  /**
   * When a change's step starts, draws, holds and ends, each worked out the one way, so a time put
   * together from them falls in the phase it was made for.
   *
   * @param index - The change's place in the history.
   * @returns The times.
   */
  public timesOf(index: number): StepTimes {
    const start = required(this.starts[index], `change ${index}'s start`);
    const { drawSeconds, holdSeconds } = this.timing(index);
    const drawStart = start + required(this.leadIns[index], `change ${index}'s lead-in`);
    const holdStart = drawStart + drawSeconds;
    return { start, drawStart, holdStart, end: holdStart + holdSeconds };
  }

  /**
   * Sets how long the camera gets before a change draws, once it has said how long its move to the
   * change takes, from the step's start: every step after it moves on as much.
   *
   * @param index - The change's place in the history.
   * @param seconds - The lead-in, at 1×.
   */
  public setLeadIn(index: number, seconds: number): void {
    required(this.leadIns[index], `change ${index}'s lead-in`);
    this.leadIns[index] = seconds;
    this.retime(index);
  }

  /**
   * When the clock turns to a new year after a time: on each run between two changes' dates, and on to
   * the end, as it gets to each new year's first day (`clockOn`); never inside a change's step, whose
   * clock stands on its date.
   *
   * @param from - Seconds at 1× into the play.
   * @returns Each time, seconds at 1× into the play, in order.
   */
  public yearTurns(from: number): number[] {
    return this.runs.flatMap((_, run) => {
      const [first, last] = [yearOf(this.runFrom(run)) + 1, yearOf(this.runTo(run))];
      const years = Array.from({ length: Math.max(0, last - first + 1) }, (_unused, place) => first + place);
      const times = years.map(year => this.runEnd(run) - clockSeconds((this.runTo(run) - Date.UTC(year, 0, 1)) / YEAR_MS));
      return times.filter(time => time > from);
    });
  }

  /**
   * Plays on from a time towards another, no further than the end: each change it gets to the start of
   * on the way planned first, in order (its `StepPlanner`), whose lead-in moves every later change on.
   *
   * @param from - Seconds at 1× into the play, where it is.
   * @param to - Seconds at 1× into the play, where it goes.
   * @returns Where it gets: there, or the end.
   */
  public reach(from: number, to: number): number {
    return this.planTo(from, () => to);
  }

  /**
   * Skips on from a time: from the clock's run, or a change's date before it starts, to the next change
   * as it starts to draw, started, its camera's move planned and made and nothing of it drawn; from
   * inside a change's step, to its end, done.
   *
   * @param seconds - Seconds at 1× into the play.
   * @returns Where it gets, or `null` once every step has ended.
   */
  public skipFrom(seconds: number): number | null {
    if (this.skipTarget(seconds) === null) return null;
    // Where the next change starts to draw is where its camera's move ends, planned as the skip gets to its start.
    return this.planTo(seconds, () => this.skipTarget(seconds) ?? seconds);
  }

  /**
   * Plays on from a time to where a target is as the changes are planned, no further than the end: each
   * change it gets to the start of on the way planned first, in order, its lead-in moving every later
   * change on, and maybe the target.
   *
   * @param from - Seconds at 1× into the play, where it is.
   * @param target - Where it goes, as the steps planned so far have it.
   * @returns Where it gets.
   */
  private planTo(from: number, target: () => number): number {
    const reach = () => Math.min(target(), this.length);
    let index = countWhile(this.starts, start => start < from);
    for (let step = this.step(index); step && step.start < reach(); step = this.step(index)) {
      this.setLeadIn(index, this.planner(step));
      index += 1;
    }
    return reach();
  }

  /**
   * Where a skip from a time goes, as the steps are planned so far (`skipFrom`).
   *
   * @param seconds - Seconds at 1× into the play.
   * @returns The time, or `null` once every step has ended.
   */
  private skipTarget(seconds: number): number | null {
    const next = countWhile(this.ends, end => end <= seconds);
    if (next === this.dates.length) return null;
    const { start, drawStart, end } = this.timesOf(next);
    return start < seconds ? end : drawStart;
  }

  /**
   * Where the play is inside a change's step: nothing drawn while the camera gets there, all of it once
   * it holds, the phase's own share of it between.
   *
   * @param index - The change's place in the history.
   * @param time - Seconds at 1× into the play, inside the step.
   * @returns Where it is.
   */
  private inStep(index: number, time: number): PlayPoint {
    const { start, drawStart, holdStart } = this.timesOf(index);
    const { drawSeconds, holdSeconds } = this.timing(index);
    const point = { cursor: index, clock: required(this.dates[index], `change ${index}'s date`), elapsed: time - start };
    const step = { index, leadIn: drawStart - start };
    if (time < drawStart) return { ...point, step: { ...step, phase: 'pre', progress: 0, holdProgress: 0 } };
    if (time < holdStart) return { ...point, step: { ...step, phase: 'draw', progress: Math.min((time - drawStart) / drawSeconds, 1), holdProgress: 0 } };
    return { ...point, step: { ...step, phase: 'hold', progress: 1, holdProgress: Math.min((time - holdStart) / holdSeconds, 1) } };
  }

  /**
   * Works out when each step starts and ends, from one change on: the clock's run into its date after
   * the one before ends, then its lead-in, its drawing and its hold.
   *
   * @param from - The first change to work out again.
   */
  private retime(from: number): void {
    for (let index = from; index < this.dates.length; index++) {
      this.starts[index] = this.runStart(index) + this.runSeconds(index);
      this.ends[index] = this.timesOf(index).end;
    }
  }

  /**
   * The clock at a time on its run into a change's date, or on to the end: the date less the years
   * left, to the millisecond, so a date seeked to is the date shown.
   *
   * @param run - The run: into the change at that place in the history, or, past the last, on to the end.
   * @param time - Seconds at 1× into the play, on the run.
   * @returns The clock.
   */
  private clockOn(run: number, time: number): number {
    if (time <= this.runStart(run)) return this.runFrom(run);
    return this.runTo(run) - Math.round(clockYears(this.runEnd(run) - time) * YEAR_MS);
  }

  /**
   * When the clock's run into a change's date starts: as the step before ends, or at the play's start.
   *
   * @param run - The run.
   * @returns Seconds at 1× into the play.
   */
  private runStart(run: number): number {
    return run === 0 ? 0 : required(this.ends[run - 1], `change ${run - 1}'s end`);
  }

  /**
   * When the clock's run gets to its date: as the change's step starts, or, past the last, at the play's end.
   *
   * @param run - The run.
   * @returns Seconds at 1× into the play.
   */
  private runEnd(run: number): number {
    return this.starts[run] ?? this.length;
  }

  /**
   * How long the clock's run into a change's date takes.
   *
   * @param run - The run.
   * @returns Seconds at 1×.
   */
  private runSeconds(run: number): number {
    return required(this.runs[run], `the clock's run ${run}`);
  }

  /**
   * Where the clock's run into a change's date starts: the date before, or history's first.
   *
   * @param run - The run.
   * @returns The date, a timestamp.
   */
  private runFrom(run: number): number {
    return run === 0 ? this.facts.range.start : required(this.dates[run - 1], `change ${run - 1}'s date`);
  }

  /**
   * Where the clock's run ends: the change's date, or the end past the last.
   *
   * @param run - The run.
   * @returns The date, a timestamp.
   */
  private runTo(run: number): number {
    return this.dates[run] ?? this.facts.range.end;
  }
}
