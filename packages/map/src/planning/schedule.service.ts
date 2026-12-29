import type { Playhead } from '@raillineage/engine/facts.types';
import { countWhile } from '@raillineage/utils/collection.utils';
import { YEAR_MS } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import type { ViewMode } from '../transitMap.types';
import type { PlannedStep } from './camera.types';
import { CAMERA_PRE_SECONDS } from './schedule.constants';
import type { Crossing, PlayPoint, ScheduledFacts, StepTiming } from './schedule.types';
import { clockSeconds, clockYears, stepTimingOf } from './schedule.utils';

/** When a change's step starts, starts drawing, is drawn whole and held, and ends, seconds at 1× into its play. */
type StepTimes = { start: number; drawStart: number; holdStart: number; end: number };

/**
 * A play's times, seconds at 1× from its history's first date: each change's step on its date (the
 * camera's lead-in, the change drawn, then held), the next on the same day starting as it ends, and the
 * clock's run from each date into the next, and on to the end (`clockSeconds`). Closed-form: where a
 * play is at a time is worked out at once, however it got there, as is where a playhead is on it. A
 * step's start and end are between two changes: at its start the clock is on its date, nothing of it
 * played; at its end it is done. A lead-in is the camera's move to the change, planned as the play
 * gets to its start (`CameraPlan.shoot`, `setLeadIn`): a beat until then, every step after it moving on
 * as much, so once every move is planned the play's length is its whole.
 */
export class Schedule {
  /** How the map is seen: a stretch grows more slowly followed up close in 3D. */
  public readonly view: ViewMode;
  /** The network: the dates its changes play on, the clock's range, each change as it plays on the map. */
  private readonly facts: ScheduledFacts;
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
   * @param leadIns - The camera's lead-ins said so far, by change; a beat for each other.
   */
  public constructor(facts: ScheduledFacts, view: ViewMode, leadIns: readonly number[] = []) {
    const { range, playheads } = facts;
    this.facts = facts;
    this.view = view;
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
   * Where a playhead is on the play, held to the history (`Playheads.hold`): a change drawn in part as far
   * through its drawing, drawn whole as its hold starts; else the clock as far into its run as its date,
   * on the next change's date just before it starts.
   *
   * @param playhead - Where in the history.
   * @returns Seconds at 1× into the play.
   */
  public timeOf(playhead: Playhead): number {
    const { cursor, time, progress } = this.facts.playheads.hold(playhead);
    if (progress > 0) return this.timesOf(cursor).drawStart + progress * this.timing(cursor).drawSeconds;
    return this.runStart(cursor) + (this.runSeconds(cursor) - clockSeconds((this.runTo(cursor) - time) / YEAR_MS));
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
   * The same play seen another way, a stretch growing at that view's pace, each change's lead-in kept.
   *
   * @param view - How the map is seen.
   * @returns Its schedule.
   */
  public seen(view: ViewMode): Schedule {
    return new Schedule(this.facts, view, this.leadIns);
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
   * The first change whose step starts at a time or after it.
   *
   * @param seconds - Seconds at 1× into the play.
   * @returns Its place in the history; past the last, how many there are.
   */
  public firstFrom(seconds: number): number {
    return countWhile(this.starts, start => start < seconds);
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
   * The steps a play starts and ends, going on from one time to a later one, in the order it gets to
   * them: one starting as it leaves the step's date, one ending as it gets to its end.
   *
   * @param from - Where it was, seconds at 1× into the play.
   * @param to - Where it goes.
   * @returns Each start and end it goes past.
   */
  public crossed(from: number, to: number): Crossing[] {
    const crossings: Crossing[] = [];
    // The step playing at `from`, if one is, and those after it.
    for (let index = Math.max(0, countWhile(this.starts, start => start < from) - 1); index < this.starts.length; index++) {
      // Within bounds: index < starts.length, which ends matches.
      const [start, end] = [this.starts[index]!, this.ends[index]!];
      if (start >= to) break;
      if (start >= from) crossings.push({ type: 'stepStart', index });
      if (end > from && end <= to) crossings.push({ type: 'stepEnd', index });
    }
    return crossings;
  }

  /**
   * Where a skip from a time goes: from the clock's run, or a change's date before it starts, on to the
   * next change as it starts to draw, started, its camera's beat gone by and nothing of it drawn; from
   * inside a change's step, to its end, done.
   *
   * @param seconds - Seconds at 1× into the play.
   * @returns The time, or `null` once every step has ended.
   */
  public skipFrom(seconds: number): number | null {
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
   * When a change's step starts, draws, holds and ends, each worked out the one way, so a time put
   * together from them falls in the phase it was made for.
   *
   * @param index - The change's place in the history.
   * @returns The times.
   */
  private timesOf(index: number): StepTimes {
    const start = required(this.starts[index], `change ${index}'s start`);
    const { drawSeconds, holdSeconds } = this.timing(index);
    const drawStart = start + required(this.leadIns[index], `change ${index}'s lead-in`);
    const holdStart = drawStart + drawSeconds;
    return { start, drawStart, holdStart, end: holdStart + holdSeconds };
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
