import type { NetworkFacts } from '@raillineage/engine/facts.service';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import type { PlayTime, ViewMode } from '../transitMap.types';
import { CLOSE_UP_ZOOM, NO_COVER, OPENING_MAX_ZOOM, VIEW_TILT_MS, WORLD_VIEW } from './camera.constants';
import type { CameraFrame, CameraMove, CameraPose } from './camera.types';
import { approachOf, fittingOf, openingPaddingOf, standingAfter, turnOf } from './camera.utils';
import type { FilmProps, FilmShot, FilmStep, ShotMove } from './film.types';
import { arrivalsOf } from './growth.utils';
import { fitOf } from './mercator.utils';
import type { Schedule } from './schedule.service';
import { ShotPlay } from './shotPlay.service';

/**
 * A shot as its film plans it: when it starts and how long it lasts, seconds into the film; where its
 * camera is and its play stands some seconds into it; and its play, for one that plays.
 */
type PlannedShot = {
  shot: FilmShot;
  start: number;
  seconds: number;
  poseAt: (seconds: number) => CameraPose;
  timeAt: (seconds: number) => PlayTime;
  play: ShotPlay | null;
};

/** Where the camera is as a shot starts, where the shot before left it, and whether the map is now seen another way. */
type ShotOpening = { pose: CameraPose; turned: boolean };

/** The buildings rising as the map tilts into 3D, or lying down as it lies flat, from a time of the film: from how far they stood to how far they go. */
type Rise = { start: number; from: number; to: number };

/** The camera's way through a held shot: its path, and how long it takes, ms (0 for at once). */
type HeldWay = { path: CameraMove; ms: number };

/**
 * How far the buildings stand as the map is seen: up in 3D, down flat.
 *
 * @param viewMode - How it is seen.
 * @returns 1 standing, 0 lying down.
 */
const standingIn = (viewMode: ViewMode): number => (viewMode === '3d' ? 1 : 0);

/**
 * How far the buildings stand at a time of a film: as the last rise or fall before it has them
 * (`standingAfter`), or as the film opened.
 *
 * @param rises - Its rises and falls so far, in order.
 * @param opens - How far they stood as it opened.
 * @param seconds - Seconds into the film.
 * @returns How far they stand, 0 to 1.
 */
const standingOn = (rises: readonly Rise[], opens: number, seconds: number): number => {
  const rise = rises.findLast(each => each.start <= seconds);
  return rise ? standingAfter(rise.from, rise.to, (seconds - rise.start) * 1000) : opens;
};

/**
 * Where the camera is as a film opens: where the map opens on its first shot's network, lying flat facing
 * north, the whole of it fitted in the room the map keeps as it opens (`openingPaddingOf`); a network with
 * no track where the map itself opens.
 *
 * @param shot - Its first shot.
 * @param frame - What the camera frames into.
 * @returns The pose.
 */
const openingPoseOf = (shot: FilmShot, frame: CameraFrame): CameraPose => {
  const { extent } = shot.facts;
  const fitted = extent && fitOf(extent, frame, openingPaddingOf(shot.seen.padding, frame.cover), OPENING_MAX_ZOOM, 0);
  return { ...(fitted ?? WORLD_VIEW), bearing: 0, pitch: 0 };
};

/**
 * A held shot's own move, from where the camera is, as the shot sees the map: a flight to frame the
 * whole network (`fittingOf`), none for one with no track; or down to a station at street level
 * (`approachOf`), as the map's own commands move it.
 *
 * @param move - The move.
 * @param shot - The shot.
 * @param pose - Where the camera is.
 * @param frame - What it frames into.
 * @returns The move, and how long it takes; `null` for none.
 */
const shotMoveOf = (move: ShotMove, shot: FilmShot, pose: CameraPose, frame: CameraFrame): HeldWay | null => {
  const { facts, seen } = shot;
  if ('closesUp' in move) return { path: approachOf(pose, facts.coordinateOf(move.closesUp), CLOSE_UP_ZOOM, seen.viewMode), ms: move.ms };
  const flight = facts.extent && fittingOf(pose, facts.extent, { viewMode: seen.viewMode, padding: seen.padding, frame }, Infinity);
  return flight && { path: flight, ms: move.ms };
};

/**
 * Where the camera is through a held shot: on its own move over its time, then where that ends; with
 * none, turning where it is as the map is now seen another way, over the map's turn (`VIEW_TILT_MS`), or
 * still where the shot before left it.
 *
 * @param shot - The shot.
 * @param move - Its own move; `null` for none.
 * @param opening - Where the camera is as it starts.
 * @param frame - What the camera frames into.
 * @returns Where the camera is some seconds into it.
 */
const heldPoseOf = (shot: FilmShot, move: ShotMove | null, opening: ShotOpening, frame: CameraFrame): ((seconds: number) => CameraPose) => {
  const { pose, turned } = opening;
  const way = (move && shotMoveOf(move, shot, pose, frame)) ?? (turned ? { path: turnOf(pose, shot.seen.viewMode), ms: VIEW_TILT_MS } : null);
  if (!way) return () => pose;
  const { path, ms: lasts } = way;
  return seconds => path(lasts > 0 ? (seconds * 1000) / lasts : 1);
};

/**
 * A shot planned from a time of its film, the camera where the shot before left it.
 *
 * @param shot - The shot.
 * @param start - When it starts, seconds into the film.
 * @param opening - Where the camera is as it starts.
 * @param frame - What the camera frames into.
 * @returns The shot, planned.
 */
const plannedOf = (shot: FilmShot, start: number, opening: ShotOpening, frame: CameraFrame): PlannedShot => {
  const { shows } = shot;
  if ('holds' in shows)
    return { shot, start, seconds: shows.seconds, poseAt: heldPoseOf(shot, shows.move, opening, frame), timeAt: () => shows.holds, play: null };
  const play = new ShotPlay(shot, shows, opening, frame);
  return { shot, start, seconds: play.seconds, poseAt: seconds => play.poseAt(seconds), timeAt: seconds => play.timeAt(seconds), play };
};

/**
 * The changes a shot plays, seconds into its film: each of its network's (`NetworkFacts.changes`) from where its
 * play starts on, its times and its stations' its schedule's.
 *
 * @param facts - The shot's network.
 * @param start - When the shot starts, seconds into the film.
 * @param play - Its play.
 * @returns The changes, in order.
 */
const playedStepsOf = (facts: NetworkFacts, start: number, play: ShotPlay): FilmStep[] => {
  const { schedule } = play;
  const inFilm = (time: number): number => start + play.secondsAt(time);
  const steps: FilmStep[] = [];
  for (const change of facts.changes()) {
    const times = schedule.timesOf(change.index);
    if (times.start < play.from) continue;
    const arrivals = arrivalsOf(facts.changeOnMap(change.index), schedule.timing(change.index)).map(seconds => inFilm(times.drawStart + seconds));
    steps.push({ facts, change, start: inFilm(times.start), drawStart: inFilm(times.drawStart), end: inFilm(times.end), arrivals });
  }
  return steps;
};

/**
 * A video's shots planned whole as it is made, from its opening, where the map opens on its first shot's
 * network: each held shot's camera on its own move (`ShotMove`), or turning as the map is seen another
 * way; each play's every change planned ahead (`ShotPlay`), from where the shot before left the camera; and
 * the buildings rising as the map tilts into 3D and lying down as it lies flat, from the shot that turns
 * it, over the map's turn, standing from the start for a film that opens in 3D. So the frame at any time
 * of it is known at once, however it got there, and so are its length, each change's times and each year's
 * turn, the cues a video sounds and captions, before a frame is drawn. Its time is real seconds; it knows
 * nothing of the map, which draws it at a time it is given (`MapProps.film`, `propsAt`).
 */
export class Film {
  /** Its shots, in order. */
  public readonly shots: readonly FilmShot[];
  /** How long it lasts, seconds. */
  public readonly length: number;
  /** Each change it plays, in order. */
  public readonly steps: readonly FilmStep[];
  /** When the clock turns to a new year as it plays, seconds into it, in order (`Schedule.yearTurns`). */
  public readonly years: readonly number[];
  /** Its shots as planned, in order. */
  private readonly planned: readonly PlannedShot[];
  /** How far the buildings stand as it opens: as its first shot sees the map. */
  private readonly opensStanding: number;
  /** Each rise and fall of the buildings, in order. */
  private readonly rises: readonly Rise[];

  /**
   * @param shots - Its shots, in order: one at least.
   * @param size - The frame's size, pixels: what its camera frames into, no panel over it.
   * @throws {Error} For no shots.
   */
  public constructor(shots: readonly FilmShot[], size: { width: number; height: number }) {
    const first = required(shots[0], "a film's first shot");
    const frame: CameraFrame = { ...size, cover: NO_COVER };
    const planned: PlannedShot[] = [];
    let pose = openingPoseOf(first, frame);
    // The map opens lying flat: a shot seen in 3D turns it.
    let view: ViewMode = '2d';
    let length = 0;
    for (const shot of shots) {
      const next = plannedOf(shot, length, { pose, turned: shot.seen.viewMode !== view }, frame);
      planned.push(next);
      pose = next.poseAt(next.seconds);
      view = shot.seen.viewMode;
      length += next.seconds;
    }
    this.shots = shots;
    this.planned = planned;
    this.length = length;
    this.steps = planned.flatMap(({ shot, start, play }) => (play ? playedStepsOf(shot.facts, start, play) : []));
    this.years = planned.flatMap(({ start, play }) => play?.schedule.yearTurns(play.from).map(time => start + play.secondsAt(time)) ?? []);
    this.opensStanding = standingIn(first.seen.viewMode);
    const rises: Rise[] = [];
    for (const [place, { shot, start }] of planned.entries()) {
      const before = planned[place - 1];
      if (before && before.shot.seen.viewMode !== shot.seen.viewMode)
        rises.push({ start, from: standingOn(rises, this.opensStanding, start), to: standingIn(shot.seen.viewMode) });
    }
    this.rises = rises;
  }

  /**
   * The shot at a time, by its place: the one playing then; a shot of no length is at no time but the
   * last, at the film's end.
   *
   * @param seconds - Seconds into the film; held to it.
   * @returns Its place among the shots.
   */
  public indexAt(seconds: number): number {
    const within = clamp(seconds, 0, this.length);
    const index = this.planned.findIndex(each => within < each.start + each.seconds);
    return index === -1 ? this.planned.length - 1 : index;
  }

  /**
   * When a shot starts.
   *
   * @param index - Its place among the shots.
   * @returns Seconds into the film.
   */
  public startOf(index: number): number {
    return this.plannedShot(index).start;
  }

  /**
   * How long a shot lasts: a held one as long as it holds, a play from where it starts to the end, at its
   * speed, every change waiting for its camera's move there.
   *
   * @param index - Its place among the shots.
   * @returns Seconds.
   */
  public secondsOf(index: number): number {
    return this.plannedShot(index).seconds;
  }

  /**
   * Where the camera is at a time.
   *
   * @param seconds - Seconds into the film; held to it.
   * @returns The pose.
   */
  public poseAt(seconds: number): CameraPose {
    const within = clamp(seconds, 0, this.length);
    const planned = this.plannedShot(this.indexAt(within));
    return planned.poseAt(within - planned.start);
  }

  /**
   * How far the buildings stand at a time: rising from the shot that tilts the map into 3D, lying down
   * from the one that lays it flat, over the map's turn (`standingAfter`), from wherever they stood.
   *
   * @param seconds - Seconds into the film.
   * @returns 0 lying down, 1 standing.
   */
  public standingAt(seconds: number): number {
    return standingOn(this.rises, this.opensStanding, clamp(seconds, 0, this.length));
  }

  /**
   * The schedule a time of the film plays on: its shot's play's, every lead-in planned; none for a shot
   * that holds the network still.
   *
   * @param seconds - Seconds into the film.
   * @returns The schedule; `null` for none.
   */
  public scheduleAt(seconds: number): Schedule | null {
    return this.plannedShot(this.indexAt(seconds)).play?.schedule ?? null;
  }

  /**
   * The map's props at a time, its shot's: its network, where its play stands (the moment it holds, or
   * seconds into its play's schedule), how it sees the map, what is over it, its play's speed (1 held),
   * and the film there, which the map draws it by.
   *
   * @param seconds - Seconds into the film; held to it.
   * @returns The props.
   */
  public propsAt(seconds: number): FilmProps {
    const within = clamp(seconds, 0, this.length);
    const { shot, start, timeAt, play } = this.plannedShot(this.indexAt(within));
    const { facts, seen, overlay } = shot;
    return { facts, time: timeAt(within - start), ...seen, overlay, cover: NO_COVER, speed: play?.speed ?? 1, film: { film: this, seconds: within } };
  }

  /**
   * A shot as planned.
   *
   * @param index - Its place among the shots.
   * @returns The shot.
   */
  private plannedShot(index: number): PlannedShot {
    return required(this.planned[index], `the film's shot ${index}`);
  }
}
