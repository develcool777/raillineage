import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, Playhead } from '@raillineage/engine/facts.types';
import { YEAR_MS } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import type { PlannedStep } from '../planning/camera.types';
import { Schedule } from '../planning/schedule.service';
import type { Phase, PlayPoint } from '../planning/schedule.types';
import { UNTOUCHED_BASE } from '../steps/animation.constants';
import { StepAnimation } from '../steps/animation.service';
import type { BaseNetwork } from '../steps/animation.types';
import type { ActivePlayback, PlayerEvent, PlayerSettings, ShownAt, StepPlanner } from './player.types';

/**
 * Plays a network's history, its facts' changes (`NetworkFacts.changes`), as its schedule times it: the
 * clock runs between dates, stops on a date, and plays that date's changes one after another, each a
 * step through its phases. A plan's changes have no date: once the clock reaches the end, they play one
 * after another while it stands there. It is a time along the schedule, seconds at 1×, and everything
 * it says is the schedule's at that time, however it got there: `tick` moves it on, at the speed the
 * props say, its commands move it anywhere. As it gets to a change's start, its planner plans the
 * camera's move to it, which the change waits for. Knows nothing of the map, and reports what it went
 * past as events. Its state is read through getters, changed only by its commands.
 */
export class Player {
  /** Where it is, seconds at 1× into the play. */
  private time: number;
  /** Whether the time moves on with `tick`. */
  private running = false;
  /** When each change plays, as the map is seen. */
  private schedule: Schedule;
  /** What is at the time: the changes done, the clock, the change playing. */
  private point: PlayPoint;
  /** The step playing now, if any, its animation made once as it starts. */
  private current: ActivePlayback | null = null;
  /** Today: where a player starts, until it is told otherwise. */
  public readonly today: number;
  /** Where the clock ends: today, or a dated step after it. Planned steps play here. */
  public readonly end: number;
  /** The network: where in its history it can be, its changes, each as it plays on the map, and where everything is. */
  private readonly facts: NetworkFacts;
  /** The changes to play, in the order they play. */
  private readonly changes: readonly ChangeInfo[];
  /** How it is set: the map's props, read each time, never kept. */
  private readonly settings: () => PlayerSettings;
  /** Plans the camera's move to each change as the play gets to its start, saying how long the change waits for it. */
  private readonly planner: StepPlanner;

  /**
   * @param facts - The network's facts.
   * @param settings - The map's props, read each time.
   * @param planner - Plans each change's camera as it starts (`CameraPlan.shoot`).
   */
  public constructor(facts: NetworkFacts, settings: () => PlayerSettings, planner: StepPlanner) {
    this.facts = facts;
    this.changes = facts.changes();
    this.today = facts.range.today;
    this.end = facts.range.end;
    this.settings = settings;
    this.planner = planner;
    this.schedule = new Schedule(facts, settings().viewMode);
    // Today, nothing drawn: between two changes, none playing.
    this.time = this.schedule.timeOf(facts.playheads.today());
    this.point = this.schedule.pointAt(this.time);
  }

  /** The clock, as a UTC timestamp. */
  public get clock(): number {
    return this.point.clock;
  }

  /** Steps that have happened. */
  public get cursor(): number {
    return this.point.cursor;
  }

  /** Whether the time moves on with `tick`. */
  public get playing(): boolean {
    return this.running;
  }

  /** Where it is, seconds at 1× into the play: what the camera's plan is read at. */
  public get seconds(): number {
    return this.time;
  }

  /** The step playing, as the camera plans it (`Schedule.step`); `null` between steps. */
  public get step(): PlannedStep | null {
    const { step } = this.point;
    return step ? this.schedule.step(step.index) : null;
  }

  /** Playback speed multiplier. */
  public get speed(): number {
    return this.settings().speed;
  }

  /** The step playing now, if any: read only. */
  public get active(): Readonly<ActivePlayback> | null {
    return this.current;
  }

  /** The change after those done: the one playing, if one is, else the one it plays next; `null` once every one has played. */
  public get next(): ChangeInfo | null {
    return this.changes[this.point.cursor] ?? null;
  }

  /** Where it is: the changes done, the clock, and how far the next change has been drawn. */
  public get playhead(): Playhead {
    return { cursor: this.point.cursor, time: this.point.clock, progress: this.progress };
  }

  /** Whether the step playing is on the map: once the camera has got there, it draws, then holds. */
  public get drawing(): boolean {
    return this.phase === 'draw' || this.phase === 'hold';
  }

  /** Where the map is, as its stations are named: the steps done, and the one playing once it is on the map (`drawing`), and the clock. */
  public get shownAt(): ShownAt {
    return { cursor: this.drawing ? this.cursor + 1 : this.cursor, time: this.clock };
  }

  /**
   * Whether the map shows a plan: its playhead in one (`Playheads.inPlan`), or the camera on its way to
   * a planned change about to draw, which no playhead tells.
   */
  public get inPlan(): boolean {
    return this.facts.playheads.inPlan(this.playhead) || this.current?.change.time === null;
  }

  /** The active step's phase, or `null` between steps. */
  public get phase(): Phase | null {
    return this.point.step?.phase ?? null;
  }

  /** How far through its drawing time the active change is, linear: 0 during `pre`, 1 during `hold`. Each kind of step eases it as it draws. */
  public get progress(): number {
    return this.point.step?.progress ?? 0;
  }

  /** How far the active step's highlight has faded: 0 → 1 over `hold`. */
  public get holdProgress(): number {
    return this.point.step?.holdProgress ?? 0;
  }

  /** What the change playing asks of the network under it, at the phase it is in; between changes, nothing. */
  public get base(): BaseNetwork {
    const { step } = this.point;
    return this.current && step ? this.current.animation.baseAt(step.phase, step.progress) : UNTOUCHED_BASE;
  }

  /**
   * Waits, before the step playing draws, as long as its camera's move to it, planned again (the view
   * turned on its way there), from the step's start: every change after it plays as much later.
   *
   * @param seconds - The lead-in, at 1×, from the step's start.
   */
  public retimeLeadIn(seconds: number): void {
    const { step } = this.point;
    if (!step) return;
    this.schedule.setLeadIn(step.index, seconds);
    this.place();
  }

  /**
   * Times the play again as the map is now seen (another view grows a stretch at another pace), as far
   * through the change playing's phase, or the clock's run, as it was: the playhead stays where it is.
   */
  public rebuild(): void {
    const { viewMode } = this.settings();
    if (viewMode === this.schedule.view) return;
    this.schedule = this.schedule.seen(viewMode);
    this.time = this.schedule.timeAt(this.point);
    this.place();
  }

  /**
   * Plays: on from here, or from a playhead. At the end, where everything has played, it starts again:
   * from history's first date or, for a network with a plan, from today, where the plan starts.
   *
   * @param from - Where from: here, unless given.
   */
  public play(from?: Playhead): void {
    if (from) this.seek(from);
    else if (this.time >= this.schedule.length) this.seek(this.facts.playheads.start());
    this.running = true;
  }

  /** Pauses where it is. */
  public pause(): void {
    this.running = false;
  }

  /**
   * Moves to a playhead, as a video player's seek does: playing, it plays on from there; paused, it
   * stays paused (at the end, where everything has played, playing ends on the next frame). The cursor
   * is held to the history and the clock to its change's years: from the last change done's date
   * (history's start for none) to the next one's (the end for a plan's). A change drawn in part stands
   * on its date, past the camera's lead-in, drawn so far, as playing left it.
   *
   * @param to - Where to.
   */
  public seek(to: Playhead): void {
    this.time = this.schedule.timeOf(to);
    this.place();
  }

  /**
   * A year back or on, within the history.
   *
   * @param direction - Back (-1) or on (1).
   */
  public stepYear(direction: -1 | 1): void {
    this.seek(this.facts.playheads.on(this.clock + direction * YEAR_MS));
  }

  /** To just before the change before the one playing (or last played): it plays again if playing. */
  public previousChange(): void {
    const current = this.current?.change.index ?? this.cursor - 1;
    this.seek(this.facts.playheads.before(Math.max(current - 1, 0)));
  }

  /**
   * Moves on while playing, at the speed the props say.
   *
   * @param seconds - Real seconds since the last tick.
   * @returns What it went past.
   */
  public tick(seconds: number): PlayerEvent[] {
    const to = this.time + seconds * this.speed;
    return this.running ? this.moveTo(() => to) : [];
  }

  /**
   * On to the next change, started, as it starts to draw, its camera's move made and nothing of it
   * drawn: told as it starts, so the map frames and names it, paused or playing; or, from inside a
   * change, to its end, done.
   *
   * @returns What it went past.
   */
  public skip(): PlayerEvent[] {
    const from = this.time;
    if (this.schedule.skipFrom(from) === null) return [];
    // Where the next change starts to draw is where its camera's move ends, planned as the skip gets to its start.
    return this.moveTo(() => this.schedule.skipFrom(from) ?? from);
  }

  /**
   * Moves on to a later time, no further than the end, where, playing, it stops. Each change it gets to
   * the start of on the way is planned first, in order (`StepPlanner`): its lead-in moves every later
   * change on, and may move where it goes.
   *
   * @param target - Where to, seconds at 1× into the play, as the steps planned so far have it.
   * @returns Each step it went past the start or the end of, in order, and the end if it got there playing.
   */
  private moveTo(target: () => number): PlayerEvent[] {
    const from = this.time;
    const reach = () => Math.min(target(), this.schedule.length);
    let index = this.schedule.firstFrom(from);
    for (let step = this.schedule.step(index); step && step.start < reach(); step = this.schedule.step(index)) {
      this.schedule.setLeadIn(index, this.planner(step));
      index += 1;
    }
    const to = reach();
    const events: PlayerEvent[] = this.schedule
      .crossed(from, to)
      .map(({ type, index: crossed }) => ({ type, change: required(this.changes[crossed], `change ${crossed}`) }));
    this.time = to;
    this.place();
    if (this.running && to >= this.schedule.length) {
      this.running = false;
      events.push({ type: 'end' });
    }
    return events;
  }

  /** Reads the schedule at the time: where it is, and the step playing, its animation made as it starts and kept while it plays. */
  private place(): void {
    this.point = this.schedule.pointAt(this.time);
    const { step, elapsed } = this.point;
    if (!step) {
      this.current = null;
      return;
    }
    const timing = this.schedule.timing(step.index);
    const kept = this.current?.change.index === step.index && this.current.animation.timing === timing ? this.current.animation : null;
    this.current = {
      change: required(this.changes[step.index], `change ${step.index}`),
      animation: kept ?? new StepAnimation(this.facts.changeOnMap(step.index), timing, this.facts),
      elapsed,
      preSeconds: step.leadIn,
    };
  }
}
