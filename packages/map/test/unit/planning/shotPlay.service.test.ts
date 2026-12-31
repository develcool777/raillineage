import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { NO_COVER, VIEW_TILT_MS } from '../../../src/planning/camera.constants';
import { CameraPlan } from '../../../src/planning/camera.service';
import type { CameraPose, CameraSetup } from '../../../src/planning/camera.types';
import { seenAs, turnOf } from '../../../src/planning/camera.utils';
import type { FilmShot, ShotSeen } from '../../../src/planning/film.types';
import { Schedule } from '../../../src/planning/schedule.service';
import { ShotPlay } from '../../../src/planning/shotPlay.service';

/** The frame its camera frames into. */
const FRAME = { width: 1920, height: 1080, cover: NO_COVER };
/** Where the shot before left the camera: over the tiny line, lying flat. */
const LEFT: CameraPose = { center: [0.02, 51.5], zoom: 12, bearing: 0, pitch: 0 };

/**
 * The tiny network's play from where playing it starts, at a speed, seen a way.
 *
 * @param seen - How it is seen.
 * @param speed - How fast.
 * @returns The shot, and what it shows.
 */
const shotOf = (seen: ShotSeen, speed = 1) => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const shows = { plays: facts.playheads.start(), speed };
  const shot: FilmShot = { facts, shows, seen, overlay: null };
  return { facts, shot, shows };
};

/** In 3D, following. */
const FOLLOWING: ShotSeen = { viewMode: '3d', camera: 'follow', drift: false, padding: { top: 60, right: 60, bottom: 60, left: 60 } };

describe('ShotPlay', () => {
  test('plays from where it starts to the end at its speed, its time real seconds, its play seconds at 1× into its schedule', () => {
    const { shot, shows } = shotOf(FOLLOWING, 4);
    const play = new ShotPlay(shot, shows, { pose: LEFT, turned: false }, FRAME);
    expect(play.from).toBe(play.schedule.timeOf(shows.plays));
    expect(play.seconds).toBeCloseTo((play.schedule.length - play.from) / 4, 9);
    expect([play.timeAt(2), play.secondsAt(play.timeAt(2))]).toEqual([play.from + 8, 2]);
  });

  test('turns the camera where the shot before left it, the map now seen another way, as the map turns, until its plan takes it at the first change it moves to, from where the turn had got', () => {
    const { facts, shot, shows } = shotOf(FOLLOWING);
    const play = new ShotPlay(shot, shows, { pose: LEFT, turned: true }, FRAME);
    const turn = turnOf(LEFT, '3d');
    const first = play.schedule.timesOf(0);
    const before = play.secondsAt(first.start) / 2;
    expect(play.poseAt(before)).toEqual(turn((before * 1000) / VIEW_TILT_MS));
    // Its plan's from the first change on, set off from where the turn had got: as the map's own planner has it.
    const setup: CameraSetup = { ...FOLLOWING, speed: 1, frame: FRAME };
    const planned = new CameraPlan(facts);
    const schedule = new Schedule(facts, '3d', step => planned.shoot(step, step.start, turn((play.secondsAt(step.start) * 1000) / VIEW_TILT_MS), setup));
    schedule.reach(play.from, Infinity);
    const during = (first.start + first.drawStart) / 2;
    expect(play.poseAt(play.secondsAt(during))).toEqual(required(planned.poseAt(during) ?? undefined, 'its pose'));
    expect(play.schedule.timesOf(0)).toEqual(schedule.timesOf(0));
  });

  test('leaves the camera where the shot before left it while its plan does not have it: a free camera, turning only as the map is seen another way', () => {
    const { shot, shows } = shotOf({ ...FOLLOWING, camera: 'free' });
    const still = new ShotPlay(shot, shows, { pose: LEFT, turned: false }, FRAME);
    expect([still.poseAt(0), still.poseAt(still.seconds)]).toEqual([LEFT, LEFT]);
    const turned = new ShotPlay(shot, shows, { pose: LEFT, turned: true }, FRAME);
    expect(turned.poseAt(turned.seconds)).toEqual(seenAs(LEFT, '3d'));
  });
});
