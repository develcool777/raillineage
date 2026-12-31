import { boundsOf, distanceKm } from '@raillineage/utils/geometry.utils';
import { CHASE_FLIGHT_PEAK_ZOOM, CLOSE_UP_ZOOM, FREE_CAMERA_PRE_SECONDS, OVERVIEW_MAX_ZOOM, VIEW_3D_PITCH } from './camera.constants';
import type { CameraFacts, CameraMove, CameraPose, CameraSetup, CameraTake, PlannedStep, RideCourse } from './camera.types';
import {
  chaseFlightMsOf,
  courseOf,
  driftedBearing,
  driftsIn,
  framesAt,
  framingMsOf,
  framingOf,
  hasInView,
  middleOf,
  overviewStationsOf,
  paddingWith,
  ridesAlong,
  tiltOf,
} from './camera.utils';
import { flightOf } from './flight.utils';
import { fitOf } from './mercator.utils';
import { bearingBetween, chaseOf, rideBearingsOf, ridePoseAt } from './ride.utils';
import { CAMERA_PRE_SECONDS } from './schedule.constants';

/** A move planned to a change: its way there, how long it takes, ms, where it ends, and the stretch it then rides. */
type PlannedMove = { path: CameraMove; ms: number; rest: CameraPose; course: RideCourse | null };

/**
 * Where the camera is as a play plays, seconds at 1× into it: one planner for every map that plays, the
 * explorer's, which plans each change as it starts, and a video's, all of them ahead (`Film`), each move
 * from where the plan has the camera then or, until it has it (a video's shot before, or a hand, a
 * command or a jump in time having taken it from the plan), from where the camera is. It frames each
 * change as the props say, as close as it fits, down to street level; in 3D, following, it flies down to
 * where a stretch ridden as a train runs starts and rides along it as it is drawn; once still, it holds
 * there, or in 3D drifts round what it looks at. Its moves are MapLibre's, worked out without a map
 * (`fitOf`, `flightOf`), so where the camera is at a time is known at once, however the play got there,
 * and how long each change waits for it (its lead-in) is known as it starts, ahead of any frame. It keeps
 * each take from its time on, so a play planned whole ahead has the camera at any time of it.
 */
export class CameraPlan {
  /** The network: each change as it plays on the map, where everything is, and what the map has on it before a change. */
  private readonly facts: CameraFacts;
  /** The camera from each change planned, and each hold, on, in the play's order, while it is the plan's; none while it is not. */
  private takes: CameraTake[] = [];

  /**
   * @param facts - The network's facts.
   */
  public constructor(facts: CameraFacts) {
    this.facts = facts;
  }

  /** Whether the camera is the plan's: from the first change it moves the camera to, or a hold, until it is let go (`release`). */
  public get following(): boolean {
    return this.takes.length > 0;
  }

  /**
   * Where the camera is at a time, as planned: on the move of the take it is in, riding, or at rest,
   * drifting if it drifts.
   *
   * @param seconds - Seconds at 1× into the play.
   * @returns The pose; `null` while the camera is not the plan's, or before its first take.
   */
  public poseAt(seconds: number): CameraPose | null {
    const take = this.takes.findLast(each => each.from <= seconds);
    if (!take) return null;
    const { move, ride } = take;
    if (move && seconds < take.from + move.seconds) return move.path((seconds - take.from) / move.seconds);
    if (ride && seconds < take.settles) return ridePoseAt(ride, seconds);
    if (!take.drifts) return take.rest;
    return { ...take.rest, bearing: driftedBearing(take.rest.bearing, Math.max(0, seconds - take.settles) / take.speed) };
  }

  /**
   * Holds the camera from a time on where it is, drifting there if it drifts: where a play opens, or a
   * view turned to between changes.
   *
   * @param time - Seconds at 1× into the play.
   * @param pose - Where the camera is.
   * @param setup - How it is set.
   */
  public hold(time: number, pose: CameraPose, setup: CameraSetup): void {
    this.cut({ from: time, move: null, ...this.restOf(pose, time, null, setup) });
  }

  /** Lets the camera go, something else having taken it (a hand, a command's move, a jump in time): it stays where that leaves it until a change moves it again. */
  public release(): void {
    this.takes = [];
  }

  /**
   * Plans the camera for a change from a time: as it starts (or still on its way there, the view turned),
   * its move to it, which it waits for, from where the plan has the camera, or from where the camera is
   * while it is not the plan's; once it draws, as now seen, riding the rest of it in 3D. A camera that has
   * nothing to frame or already frames it does not move: the change waits a beat, and the camera goes on
   * as it was, the plan's or not. A free camera never moves, and is let go.
   *
   * @param step - The change's step, as its schedule has it.
   * @param time - When, seconds at 1× into the play: its start, or later.
   * @param camera - Where the camera is: what a move starts from while the camera is not the plan's.
   * @param setup - How it is set.
   * @returns How long the change waits for the camera, seconds at 1× from its start.
   */
  public shoot(step: PlannedStep, time: number, camera: CameraPose, setup: CameraSetup): number {
    const pose = this.poseAt(time) ?? camera;
    const drawStart = step.start + step.leadIn;
    const beat = time - step.start + FREE_CAMERA_PRE_SECONDS;
    if (setup.camera === 'free') {
      this.release();
      return time < drawStart ? beat : step.leadIn;
    }
    if (time >= drawStart) return this.reshoot(step, time, pose, setup);
    const move = this.moveFor(step, pose, setup);
    if (!move) return beat;
    const seconds = (move.ms / 1000) * setup.speed;
    const arrives = time + seconds;
    this.cut({
      from: time,
      move: { path: move.path, seconds },
      ...this.restOf(move.rest, arrives, move.course && { course: move.course, drawStart: arrives }, setup),
    });
    return arrives - step.start;
  }

  /**
   * Takes the camera from a take's time on: what was planned from then is planned again.
   *
   * @param take - The take.
   */
  private cut(take: CameraTake): void {
    while ((this.takes.at(-1)?.from ?? -Infinity) >= take.from) this.takes.pop();
    this.takes.push(take);
  }

  /**
   * The camera's move to a change as it starts, as its mode frames it: in 3D, following, a stretch
   * ridden, a flight down to where it starts, up over the city on the way, the farther the longer; else a
   * flight to frame it, with the network round it in overview. None where it has nothing to frame, or
   * the camera already frames it (`framesAt`, `hasInView`).
   *
   * @param step - The change's step.
   * @param pose - Where the camera is.
   * @param setup - How it is set.
   * @returns The move; `null` for none.
   */
  private moveFor(step: PlannedStep, pose: CameraPose, setup: CameraSetup): PlannedMove | null {
    const { facts } = this;
    const change = facts.changeOnMap(step.index);
    const { points, room } = framingOf(change, facts);
    if (setup.camera === 'overview') for (const station of overviewStationsOf(facts, step.index)) points.push(facts.coordinateOf(station));
    const bounds = boundsOf(points);
    if (!bounds) return null;
    const leastMs = (CAMERA_PRE_SECONDS * 1000) / setup.speed;
    if (ridesAlong(setup, step.timing)) {
      const course = courseOf(change, step.timing, facts);
      const start = course ? chaseOf(course, 0).center : middleOf(bounds);
      // It faces as it did all the way: a turn on top of the flight would swing the whole city round at once.
      const rest = { center: start, zoom: CLOSE_UP_ZOOM, bearing: pose.bearing, pitch: VIEW_3D_PITCH };
      const flightMs = chaseFlightMsOf(distanceKm(pose.center, start), setup.speed, leastMs);
      return { path: flightOf(pose, rest, CHASE_FLIGHT_PEAK_ZOOM, setup.frame), ms: flightMs, rest, course };
    }
    const padding = paddingWith(setup.padding, room);
    const tilt = tiltOf(pose, setup.viewMode);
    const framing = fitOf(bounds, setup.frame, padding, setup.camera === 'overview' ? OVERVIEW_MAX_ZOOM : CLOSE_UP_ZOOM, tilt.bearing);
    if (!framing) return null;
    // Following, it goes to every change, however wide the frame; in overview, the change in view is enough.
    const framed = setup.camera === 'follow' ? framesAt(pose, framing) : hasInView(pose, points, framing, setup.frame, padding);
    if (framed) return null;
    const rest = { ...framing, ...tilt };
    return { path: flightOf(pose, rest, null, setup.frame), ms: framingMsOf(leastMs), rest, course: null };
  }

  /**
   * Plans a change again once it draws, as the view is turned: in 3D, following, a stretch ridden still
   * being drawn is ridden from here on, facing the way it goes; anything else holds where the camera is.
   *
   * @param step - The change's step.
   * @param time - Seconds at 1× into the play, as it draws or holds.
   * @param pose - Where the camera is, as now seen.
   * @param setup - How it is set.
   * @returns Its lead-in, as it was: the camera is the plan's from here on.
   */
  private reshoot(step: PlannedStep, time: number, pose: CameraPose, setup: CameraSetup): number {
    const drawStart = step.start + step.leadIn;
    const drawing = ridesAlong(setup, step.timing) && time < drawStart + step.timing.drawSeconds;
    const course = drawing ? courseOf(this.facts.changeOnMap(step.index), step.timing, this.facts) : null;
    if (course) {
      const { center, ahead } = chaseOf(course, time - drawStart);
      const facing = { ...pose, bearing: bearingBetween(center, ahead) ?? pose.bearing };
      this.cut({ from: time, move: null, ...this.restOf(facing, time, { course, drawStart }, setup) });
    } else this.hold(time, pose, setup);
    return step.leadIn;
  }

  /**
   * What a take comes to once it is where it goes: riding a stretch as it is drawn, from then on, to rest
   * as it is drawn whole; else at rest there. Either way it drifts, once still, if it drifts.
   *
   * @param pose - Where the camera is then: where it rests, or, riding, the way it faces as the ride starts.
   * @param time - When, seconds at 1× into the play.
   * @param ridden - The stretch it rides, and when that starts to draw; `null` for none.
   * @param setup - How the camera is set.
   * @returns The take, but for its start and move.
   */
  private restOf(
    pose: CameraPose,
    time: number,
    ridden: { course: RideCourse; drawStart: number } | null,
    setup: CameraSetup,
  ): Omit<CameraTake, 'from' | 'move'> {
    const still = { drifts: driftsIn(setup), speed: setup.speed };
    if (!ridden) return { ...still, ride: null, rest: pose, settles: time };
    const { course, drawStart } = ridden;
    const fromSeconds = time - drawStart;
    const ride = { course, drawStart, fromSeconds, bearings: rideBearingsOf(course, fromSeconds, pose.bearing, setup.speed) };
    const drawn = drawStart + course.drawSeconds;
    return { ...still, ride, rest: ridePoseAt(ride, drawn), settles: drawn };
  }
}
