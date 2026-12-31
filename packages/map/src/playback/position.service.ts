import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { Playhead } from '@raillineage/engine/facts.types';
import type { PlannedStep, StepPlanner } from '../planning/camera.types';
import { Schedule } from '../planning/schedule.service';
import type { Phase, PlayPoint } from '../planning/schedule.types';
import { playheadOf } from '../planning/schedule.utils';
import { UNTOUCHED_BASE } from '../steps/animation.constants';
import { StepAnimation } from '../steps/animation.service';
import type { BaseNetwork } from '../steps/animation.types';
import type { MapProps } from '../transitMap.types';
import type { ShownAt } from './position.types';

/**
 * Where a network's play stands at the time the map is given (`MapProps.time`), and what is there: the
 * changes done, the clock, the change whose step plays and how far through its phase, its animation made
 * once as it starts and kept while it plays. Everything it says is its schedule's at that time, however
 * the app's clock got there: it keeps no clock of its own, and moves only where it is put. Its own
 * schedule plans each change's camera as a clock plays through it (`Schedule.reach`); a film's play
 * stands on the film's, every move planned ahead (`Film.scheduleAt`). Knows nothing of the map.
 */
export class PlayPosition {
  /** When each change plays, as the map is seen: its own, which the app's clock plays the map through. */
  private times: Schedule;
  /** The schedule it stands on: its own, or a film's play's. */
  private on: Schedule;
  /** Where it is, seconds at 1× into the play. */
  private time: number;
  /** What is at the time: the changes done, the clock, the change playing. */
  private point: PlayPoint;
  /** The step playing, if any, by its change's place in the history, and as it plays on the map: made once as it starts. */
  private current: { index: number; animation: StepAnimation } | null = null;
  /** The network: each change as it plays on the map, and where everything is. */
  private readonly facts: NetworkFacts;

  /**
   * @param facts - The network's facts.
   * @param planner - Plans each change's camera as a clock plays to its start (`CameraPlan.shoot`).
   * @param where - Where the props have the play: its time, and how the map is seen.
   * @param filmed - The schedule of the film's play it stands on (`Film.scheduleAt`); `null` for its own.
   */
  public constructor(facts: NetworkFacts, planner: StepPlanner, where: Pick<MapProps, 'time' | 'viewMode'>, filmed: Schedule | null) {
    this.facts = facts;
    this.times = new Schedule(facts, where.viewMode, planner);
    this.on = filmed ?? this.times;
    this.time = this.on.timeOf(where.time);
    this.point = this.on.pointAt(this.time);
    this.place();
  }

  /** When each change plays, as the map is now seen: what the app's clock plays the map through (`TransitMap.schedule`). */
  public get schedule(): Schedule {
    return this.times;
  }

  /** Where it is, seconds at 1× into the play: what the camera's plan is read at. */
  public get seconds(): number {
    return this.time;
  }

  /** The clock, as a UTC timestamp. */
  public get clock(): number {
    return this.point.clock;
  }

  /** Steps that have happened. */
  public get cursor(): number {
    return this.point.cursor;
  }

  /** The step playing, as the camera plans it (`Schedule.step`); `null` between steps. */
  public get step(): PlannedStep | null {
    const { step } = this.point;
    return step ? this.on.step(step.index) : null;
  }

  /** The step playing, as it plays on the map; `null` between steps. */
  public get animation(): StepAnimation | null {
    return this.current?.animation ?? null;
  }

  /** Where it is in the history (`playheadOf`): the changes done, the clock, and how far the change playing has been drawn. */
  public get playhead(): Playhead {
    return playheadOf(this.point);
  }

  /** Whether the step playing is on the map: once the camera has got there, it draws, then holds. */
  public get drawing(): boolean {
    return this.phase === 'draw' || this.phase === 'hold';
  }

  /** Where the map is, as its stations are named: the steps done, and the one playing once it is on the map (`drawing`), and the clock. */
  public get shownAt(): ShownAt {
    return { cursor: this.drawing ? this.cursor + 1 : this.cursor, time: this.clock };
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
   * Stands where the props have the play: at their time, the map seen as they see it, on its own
   * schedule, or a film's play's. Another view times the same play again, a stretch growing at its pace,
   * each change's lead-in kept (`Schedule.seen`); seconds given are into the play as seen then.
   *
   * @param where - The play's time, and how the map is seen.
   * @param filmed - The schedule of the film's play it stands on; `null` for its own.
   */
  public stand(where: Pick<MapProps, 'time' | 'viewMode'>, filmed: Schedule | null): void {
    if (where.viewMode !== this.times.view) this.times = this.times.seen(where.viewMode);
    this.on = filmed ?? this.times;
    this.time = this.on.timeOf(where.time);
    this.place();
  }

  /**
   * Waits, before the step playing draws, as long as its camera's move to it, planned again (the view
   * turned on its way there), from the step's start: every change after it plays as much later, and
   * where it stands now stays where it is (the move starts from now).
   *
   * @param seconds - The lead-in, at 1×, from the step's start.
   */
  public retimeLeadIn(seconds: number): void {
    const { step } = this.point;
    if (!step) return;
    this.times.setLeadIn(step.index, seconds);
    this.place();
  }

  /** Reads the schedule it stands on at the time: where it is, and the step playing, its animation made as it starts and kept while it plays. */
  private place(): void {
    this.point = this.on.pointAt(this.time);
    const { step } = this.point;
    if (!step) {
      this.current = null;
      return;
    }
    const timing = this.on.timing(step.index);
    // Its own animation, as long as it plays the same: another view times it anew.
    if (this.current?.index === step.index && this.current.animation.timing === timing) return;
    this.current = { index: step.index, animation: new StepAnimation(this.facts.changeOnMap(step.index), timing, this.facts) };
  }
}
