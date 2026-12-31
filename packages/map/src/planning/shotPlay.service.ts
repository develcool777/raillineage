import type { Playhead } from '@raillineage/engine/facts.types';
import { VIEW_TILT_MS } from './camera.constants';
import { CameraPlan } from './camera.service';
import type { CameraFrame, CameraMove, CameraPose, CameraSetup } from './camera.types';
import { turnOf } from './camera.utils';
import type { FilmShot } from './film.types';
import { Schedule } from './schedule.service';

/**
 * A film's shot that plays a network, planned whole as it is made: from where it starts to the end, at its
 * speed, every change's camera planned ahead by the map's own planner (`CameraPlan`), from where the shot
 * before left the camera, turning there first if the map is now seen another way, as the map turns
 * (`turnOf`), until the plan takes the camera at the first change it moves to; a free camera never moves.
 * Where its play is at a time is its schedule's; where its camera is, the plan's. Knows nothing of the map.
 */
export class ShotPlay {
  /** When each change plays, every lead-in its camera's planned move. */
  public readonly schedule: Schedule;
  /** Where it starts, seconds at 1× into its schedule. */
  public readonly from: number;
  /** How fast it plays, 1 at 1×. */
  public readonly speed: number;
  /** How long it lasts, real seconds: from where it starts to the end, at its speed. */
  public readonly seconds: number;
  /** Where the camera is as it plays. */
  private readonly plan: CameraPlan;
  /** Where the camera is as the shot starts. */
  private readonly opening: CameraPose;
  /** The camera's turn as the shot starts, the map now seen another way; `null` for none. */
  private readonly turn: CameraMove | null;

  /**
   * @param shot - The shot: its network and how it sees it.
   * @param shows - Where it plays from, and how fast.
   * @param opening - Where the camera is as it starts, where the shot before left it, and whether the map is now seen another way.
   * @param frame - What the camera frames into.
   */
  public constructor(shot: FilmShot, shows: { plays: Playhead; speed: number }, opening: { pose: CameraPose; turned: boolean }, frame: CameraFrame) {
    const { facts, seen } = shot;
    const setup: CameraSetup = { ...seen, speed: shows.speed, frame };
    this.speed = shows.speed;
    this.plan = new CameraPlan(facts);
    this.opening = opening.pose;
    this.turn = opening.turned ? turnOf(opening.pose, seen.viewMode) : null;
    this.schedule = new Schedule(facts, seen.viewMode, step => this.plan.shoot(step, step.start, this.unplannedAt(step.start), setup));
    this.from = this.schedule.timeOf(shows.plays);
    this.seconds = (this.schedule.reach(this.from, Infinity) - this.from) / this.speed;
  }

  /**
   * Where its play is some real seconds into the shot.
   *
   * @param seconds - Real seconds into the shot.
   * @returns Seconds at 1× into its schedule.
   */
  public timeAt(seconds: number): number {
    return this.from + seconds * this.speed;
  }

  /**
   * When a time of its play comes, real seconds into the shot: `timeAt` the other way.
   *
   * @param time - Seconds at 1× into its schedule.
   * @returns Real seconds into the shot.
   */
  public secondsAt(time: number): number {
    return (time - this.from) / this.speed;
  }

  /**
   * Where the camera is some real seconds into the shot: where the plan has it, once it has it; before, as
   * the shot opened, turning if it turns.
   *
   * @param seconds - Real seconds into the shot.
   * @returns The pose.
   */
  public poseAt(seconds: number): CameraPose {
    const time = this.timeAt(seconds);
    return this.plan.poseAt(time) ?? this.unplannedAt(time);
  }

  /**
   * Where the camera is at a time of the play while the plan does not have it: as the shot opened, or on
   * its turn, which takes as long as the map's (`VIEW_TILT_MS`), in real time.
   *
   * @param time - Seconds at 1× into the schedule.
   * @returns The pose.
   */
  private unplannedAt(time: number): CameraPose {
    return this.turn ? this.turn((this.secondsAt(time) * 1000) / VIEW_TILT_MS) : this.opening;
  }
}
