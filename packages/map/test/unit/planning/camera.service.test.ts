import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { boundsOf, distanceKm } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import {
  CHASE_FLIGHT_MS_PER_KM,
  CLOSE_UP_ZOOM,
  EDGE_SLACK_PX,
  FREE_CAMERA_PRE_SECONDS,
  MIN_MOVE_MS,
  OVERVIEW_MAX_ZOOM,
  STATION_CARD_ROOM,
  VIEW_3D_PITCH,
  ZOOM_SLACK,
} from '../../../src/planning/camera.constants';
import { CameraPlan } from '../../../src/planning/camera.service';
import type { CameraPose, CameraSetup, PlannedStep } from '../../../src/planning/camera.types';
import { courseOf, driftedBearing, framingOf, hasInView, overviewStationsOf, paddingWith } from '../../../src/planning/camera.utils';
import { flightOf } from '../../../src/planning/flight.utils';
import { fitOf, lngLatAt, mercatorOf, worldPixelsAt } from '../../../src/planning/mercator.utils';
import { bearingBetween, chaseOf } from '../../../src/planning/ride.utils';
import { CAMERA_PRE_SECONDS } from '../../../src/planning/schedule.constants';
import { Schedule } from '../../../src/planning/schedule.service';
import type { ViewMode } from '../../../src/transitMap.types';
import { asScheduled } from '../../support/playback.utils';

/** A frame with no panel over it. */
const FRAME = { width: 1000, height: 600, cover: { top: 0, right: 0, bottom: 0, left: 0 } };
/** Room the app keeps round what is framed. */
const PADDING = { top: 10, right: 20, bottom: 30, left: 40 };
/** Where the camera is as the plan is asked: west of the tiny line, farther out. */
const CAMERA: CameraPose = { center: [-0.05, 51.49], zoom: 10, bearing: 0, pitch: 0 };

/**
 * How the camera is set: following on the flat map at 1×, keeping the room asked, unless told.
 *
 * @param setup - What is set otherwise.
 * @returns The setup.
 */
const setupOf = (setup: Partial<CameraSetup> = {}): CameraSetup => ({
  viewMode: '2d',
  camera: 'follow',
  drift: false,
  speed: 1,
  padding: PADDING,
  frame: FRAME,
  ...setup,
});

/**
 * The tiny network's first change after a date, as its schedule has it, and a plan for its camera.
 *
 * @param date - A day before the change: 1905 for red opening B – C – D, 1915 for C opening on red, 1924 for D renamed.
 * @param view - How the map is seen as it plays.
 * @returns The facts, the change's step and the plan.
 */
const changeAfter = (date: string, view: ViewMode = '2d') => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const schedule = new Schedule(facts, view, asScheduled);
  const step = required(schedule.step(facts.playheads.on(toTimestamp(date)).cursor) ?? undefined, 'the change');
  return { facts, step, plan: new CameraPlan(facts) };
};

/** Lying flat, facing north. */
const FLAT = { bearing: 0, pitch: 0 };

/**
 * Where a camera frames a change, as close as it fits, facing a way: what the plan's move to it ends at.
 *
 * @param facts - The network.
 * @param step - The change's step.
 * @param options - How it faces: the way, and its tilt, `FLAT` unless told; how the camera is set, its mode and what more it frames, `setupOf()` unless told.
 * @param options.tilt - The way it faces, and its tilt.
 * @param options.setup - How the camera is set.
 * @returns The pose.
 */
const framingPose = (
  facts: NetworkFacts,
  step: PlannedStep,
  options: { tilt?: Pick<CameraPose, 'bearing' | 'pitch'>; setup?: CameraSetup } = {},
): CameraPose => {
  const { tilt = FLAT, setup = setupOf() } = options;
  const { points, room } = framingOf(facts.changeOnMap(step.index), facts);
  const overview = setup.camera === 'overview' ? [...overviewStationsOf(facts, step.index)].map(facts.coordinateOf) : [];
  const bounds = required(boundsOf([...points, ...overview]) ?? undefined, 'something to frame');
  const fit = required(
    fitOf(bounds, FRAME, paddingWith(PADDING, room), setup.camera === 'overview' ? OVERVIEW_MAX_ZOOM : CLOSE_UP_ZOOM, tilt.bearing) ?? undefined,
    'a fit',
  );
  return { ...fit, ...tilt };
};

/**
 * A pose a little off another: farther out, within the zoom a camera stays at, and a little east, past
 * the rounding a centre counts as at another's.
 *
 * @param pose - The pose.
 * @returns The pose beside it.
 */
const besideOf = (pose: CameraPose): CameraPose => {
  const zoom = pose.zoom - ZOOM_SLACK / 2;
  const [x, y] = mercatorOf(pose.center);
  return { ...pose, zoom, center: lngLatAt([x + (10 * EDGE_SLACK_PX) / worldPixelsAt(zoom), y]) };
};

describe('CameraPlan', () => {
  test("has the camera nowhere until a change moves it: it is not the plan's", () => {
    const { plan } = changeAfter('1905-01-01');
    expect([plan.following, plan.poseAt(0)]).toEqual([false, null]);
  });

  test('flies from where the camera is to frame a change as it starts, as close as it fits, the change waiting for it as long as a calm move', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    const leadIn = plan.shoot(step, step.start, CAMERA, setupOf());
    expect(leadIn).toBeCloseTo(Math.max(MIN_MOVE_MS / 1000, CAMERA_PRE_SECONDS), 9);
    expect(plan.following).toBe(true);
    const framed = framingPose(facts, step);
    expect(plan.poseAt(step.start)?.zoom).toBeCloseTo(CAMERA.zoom, 9);
    const halfway = required(plan.poseAt(step.start + leadIn / 2) ?? undefined, 'on its way');
    expect(halfway.center[0]).toBeGreaterThan(CAMERA.center[0]);
    expect(halfway.center[0]).toBeLessThan(framed.center[0]);
    expect(plan.poseAt(step.start + leadIn)).toEqual(framed);
    // Still there as the change draws and holds: on the flat map it never drifts.
    expect(plan.poseAt(step.start + leadIn + 10)).toEqual(framed);
  });

  test('takes its time in real time at any speed: the faster the play, the more of it the move takes, never under a calm move', () => {
    const leadInAt = (speed: number) => {
      const { step, plan } = changeAfter('1905-01-01');
      return plan.shoot(step, step.start, CAMERA, setupOf({ speed }));
    };
    expect(leadInAt(0.5)).toBeCloseTo(CAMERA_PRE_SECONDS, 9);
    expect(leadInAt(2)).toBeCloseTo((2 * MIN_MOVE_MS) / 1000, 9);
    // At 2×, its 0.7 s take 1.4 s of the play: half-way through them, half-way through the move.
    const { facts, step, plan } = changeAfter('1905-01-01');
    const leadIn = plan.shoot(step, step.start, CAMERA, setupOf({ speed: 2 }));
    expect(plan.poseAt(step.start + leadIn / 2)).toEqual(flightOf(CAMERA, framingPose(facts, step), null, FRAME)(0.5));
  });

  test("stays where it frames a change already: the change waits a beat, and the camera, not the plan's, stays its own", () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    expect(plan.shoot(step, step.start, framingPose(facts, step), setupOf())).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    expect([plan.following, plan.poseAt(step.start)]).toEqual([false, null]);
  });

  test('moves from where it has the camera, while it is its own, not from where it is told the camera is', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    const framed = framingPose(facts, step);
    plan.hold(step.start, framed, setupOf());
    expect(plan.shoot(step, step.start, CAMERA, setupOf())).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    expect(plan.poseAt(step.start + 5)).toEqual(framed);
  });

  test("keeps room beside a station for its card, and frames a change in overview with the network round it, no closer than the overview's own", () => {
    const renamed = changeAfter('1924-01-01');
    renamed.plan.shoot(renamed.step, renamed.step.start, CAMERA, setupOf());
    const { points } = framingOf(renamed.facts.changeOnMap(renamed.step.index), renamed.facts);
    const card = required(
      fitOf(required(boundsOf(points) ?? undefined, 'the station'), FRAME, paddingWith(PADDING, STATION_CARD_ROOM), CLOSE_UP_ZOOM, 0) ?? undefined,
      'a fit',
    );
    expect(renamed.plan.poseAt(renamed.step.start + 1)).toEqual({ ...card, bearing: 0, pitch: 0 });
    const overview = setupOf({ camera: 'overview' });
    const wide = changeAfter('1915-01-01');
    wide.plan.shoot(wide.step, wide.step.start, CAMERA, overview);
    const framed = framingPose(wide.facts, wide.step, { setup: overview });
    expect(framed.zoom).toBeLessThanOrEqual(OVERVIEW_MAX_ZOOM);
    expect(wide.plan.poseAt(wide.step.start + 1)).toEqual(framed);
  });

  test('in overview, stays while the change is in view: it waits a beat', () => {
    const { facts, step, plan } = changeAfter('1915-01-01');
    const overview = setupOf({ camera: 'overview' });
    expect(plan.shoot(step, step.start, framingPose(facts, step, { setup: overview }), overview)).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    // Off its centre, the change still in view, as long as the camera's zoom is about the overview's.
    const aside = changeAfter('1905-01-01');
    expect(aside.plan.shoot(aside.step, aside.step.start, besideOf(framingPose(aside.facts, aside.step, { setup: overview })), overview)).toBeCloseTo(
      FREE_CAMERA_PRE_SECONDS,
      9,
    );
  });

  test('following, goes to a change it has in view off its centre, to frame it', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    const framed = framingPose(facts, step);
    const aside = besideOf(framed);
    const { points, room } = framingOf(facts.changeOnMap(step.index), facts);
    expect(hasInView(aside, points, framed, FRAME, paddingWith(PADDING, room))).toBe(true);
    expect(plan.shoot(step, step.start, aside, setupOf())).toBeCloseTo(Math.max(MIN_MOVE_MS / 1000, CAMERA_PRE_SECONDS), 9);
    expect(plan.poseAt(step.start + 5)).toEqual(framed);
  });

  test('waits a beat where the room kept leaves nowhere to frame in, the camera its own', () => {
    const { step, plan } = changeAfter('1905-01-01');
    expect(plan.shoot(step, step.start, CAMERA, setupOf({ padding: { ...PADDING, right: 500, left: 500 } }))).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    expect(plan.following).toBe(false);
  });

  test("never moves a free camera: each change waits a beat, and a camera that was the plan's is let go", () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    plan.hold(step.start, framingPose(facts, step), setupOf());
    expect(plan.shoot(step, step.start, CAMERA, setupOf({ camera: 'free' }))).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    expect([plan.following, plan.poseAt(step.start)]).toEqual([false, null]);
    // Asked again once the change draws, from the moment it does, it waits as long as it did.
    const drawStart = step.start + step.leadIn;
    expect([plan.shoot(step, drawStart, CAMERA, setupOf({ camera: 'free' })), plan.shoot(step, drawStart + 0.5, CAMERA, setupOf({ camera: 'free' }))]).toEqual([
      step.leadIn,
      step.leadIn,
    ]);
  });

  test('in 3D, following, flies down to where a stretch opening starts, facing as it did, the farther the longer; then rides along it as it is drawn, facing the way it goes', () => {
    const { facts, step, plan } = changeAfter('1905-01-01', '3d');
    const setup = setupOf({ viewMode: '3d' });
    const course = required(courseOf(facts.changeOnMap(step.index), step.timing, facts) ?? undefined, 'the stretch ridden');
    const start = chaseOf(course, 0).center;
    const leadIn = plan.shoot(step, step.start, CAMERA, setup);
    expect(leadIn).toBeCloseTo((distanceKm(CAMERA.center, start) * CHASE_FLIGHT_MS_PER_KM) / 1000, 9);
    const drawStart = step.start + leadIn;
    expect(plan.poseAt(drawStart)).toEqual({ center: start, zoom: CLOSE_UP_ZOOM, bearing: CAMERA.bearing, pitch: VIEW_3D_PITCH });
    // Halfway along, on the line round the front, turned towards the way it goes: east.
    const riding = required(plan.poseAt(drawStart + course.drawSeconds / 2) ?? undefined, 'riding');
    expect(riding.center).toEqual(chaseOf(course, course.drawSeconds / 2).center);
    expect(riding.bearing).toBeGreaterThan(CAMERA.bearing);
    expect(riding.bearing).toBeLessThanOrEqual(90);
    // Drawn whole, it stays where the ride ends.
    const ended = plan.poseAt(drawStart + course.drawSeconds);
    expect(plan.poseAt(drawStart + course.drawSeconds + 5)).toEqual(ended);
    expect(ended?.center).toEqual(chaseOf(course, course.drawSeconds).center);
  });

  test('in 3D, frames any other change still tilted, facing as it does', () => {
    const { facts, step, plan } = changeAfter('1915-01-01', '3d');
    const facing = { ...CAMERA, bearing: -20, pitch: 60 };
    plan.shoot(step, step.start, facing, setupOf({ viewMode: '3d' }));
    expect(plan.poseAt(step.start + 1)).toEqual(framingPose(facts, step, { tilt: { bearing: -20, pitch: VIEW_3D_PITCH } }));
  });

  test('in 3D, following, drifts round what it looks at once still, as asked, easing in, in real time: the faster the play, the less each second of it', () => {
    const { facts, step, plan } = changeAfter('1915-01-01', '3d');
    const bearingAt = (speed: number) => {
      const drifting = new CameraPlan(facts);
      const leadIn = drifting.shoot(step, step.start, CAMERA, setupOf({ viewMode: '3d', drift: true, speed }));
      return (seconds: number) => required(drifting.poseAt(step.start + leadIn + seconds) ?? undefined, 'still').bearing;
    };
    expect(bearingAt(1)(4)).toBeCloseTo(driftedBearing(0, 4), 9);
    expect(bearingAt(2)(4)).toBeCloseTo(driftedBearing(0, 2), 9);
    plan.shoot(step, step.start, CAMERA, setupOf({ viewMode: '3d' }));
    expect(plan.poseAt(step.start + 10)?.bearing).toBe(0);
  });

  test('in 3D, following, drifts once a ride is over, from where it ends, as asked', () => {
    const { facts, step } = changeAfter('1905-01-01', '3d');
    const course = required(courseOf(facts.changeOnMap(step.index), step.timing, facts) ?? undefined, 'the stretch ridden');
    const planned = (drift: boolean) => {
      const plan = new CameraPlan(facts);
      const leadIn = plan.shoot(step, step.start, CAMERA, setupOf({ viewMode: '3d', drift }));
      return required(plan.poseAt(step.start + leadIn + course.drawSeconds + 4) ?? undefined, 'still');
    };
    const ended = planned(false);
    expect(planned(true)).toEqual({ ...ended, bearing: expect.closeTo(driftedBearing(ended.bearing, 4), 9) });
  });

  test('holds where it is told from a time, drifting there if it drifts', () => {
    const { plan } = changeAfter('1905-01-01');
    plan.hold(3, CAMERA, setupOf());
    expect([plan.following, plan.poseAt(3), plan.poseAt(30)]).toEqual([true, CAMERA, CAMERA]);
    plan.hold(3, CAMERA, setupOf({ viewMode: '3d', drift: true }));
    expect(plan.poseAt(5)?.bearing).toBeCloseTo(driftedBearing(0, 2), 9);
  });

  test('planned again later on its way to a change, as the view turns, frames it from where the camera is then, the change waiting from its start', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    plan.hold(step.start + 0.5, CAMERA, setupOf());
    const leadIn = plan.shoot(step, step.start + 0.5, CAMERA, setupOf());
    expect(leadIn).toBeCloseTo(0.5 + Math.max(MIN_MOVE_MS / 1000, CAMERA_PRE_SECONDS), 9);
    expect(plan.poseAt(step.start + leadIn)).toEqual(framingPose(facts, step));
  });

  test('planned again as a change draws, in 3D, rides on from where it has grown to, facing the way it goes; on the flat map, holds where it is', () => {
    const { facts, step, plan } = changeAfter('1905-01-01', '3d');
    const course = required(courseOf(facts.changeOnMap(step.index), step.timing, facts) ?? undefined, 'the stretch ridden');
    const drawStart = step.start + step.leadIn;
    const halfway = drawStart + course.drawSeconds / 2;
    plan.hold(halfway, CAMERA, setupOf({ viewMode: '3d' }));
    expect(plan.shoot(step, halfway, CAMERA, setupOf({ viewMode: '3d' }))).toBe(step.leadIn);
    const { center, ahead } = chaseOf(course, course.drawSeconds / 2);
    expect(plan.poseAt(halfway)).toEqual({ center, zoom: CLOSE_UP_ZOOM, pitch: VIEW_3D_PITCH, bearing: bearingBetween(center, ahead) });
    const flat = changeAfter('1905-01-01');
    flat.plan.hold(halfway, CAMERA, setupOf());
    expect(flat.plan.shoot(flat.step, halfway, CAMERA, setupOf())).toBe(flat.step.leadIn);
    expect(flat.plan.poseAt(halfway + 1)).toEqual(CAMERA);
    // From the moment it starts to draw.
    const starting = changeAfter('1905-01-01');
    const startsDrawing = starting.step.start + starting.step.leadIn;
    expect(starting.plan.shoot(starting.step, startsDrawing, CAMERA, setupOf())).toBe(starting.step.leadIn);
    expect(starting.plan.poseAt(startsDrawing + 1)).toEqual(CAMERA);
  });

  test('planned again in 3D once a stretch is drawn, from the moment it is, holds where the camera is: there is nothing left to ride', () => {
    const { facts, step, plan } = changeAfter('1905-01-01', '3d');
    const course = required(courseOf(facts.changeOnMap(step.index), step.timing, facts) ?? undefined, 'the stretch ridden');
    const drawn = step.start + step.leadIn + course.drawSeconds;
    expect(plan.shoot(step, drawn, CAMERA, setupOf({ viewMode: '3d' }))).toBe(step.leadIn);
    expect([plan.following, plan.poseAt(drawn + 1)]).toEqual([true, CAMERA]);
  });

  test('keeps each take from its time on, so a play planned ahead has the camera at any time of it: before a later take, the earlier one; one from an earlier time plans again from then', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    expect(step.start).toBeGreaterThan(2);
    plan.hold(1, CAMERA, setupOf());
    const leadIn = plan.shoot(step, step.start, CAMERA, setupOf());
    expect([plan.poseAt(0.5), plan.poseAt(step.start - 0.5), plan.poseAt(step.start + leadIn)]).toEqual([null, CAMERA, framingPose(facts, step)]);
    // Held again from before the change: what was planned from then on goes, what came before stays.
    const closer = { ...CAMERA, zoom: 11 };
    plan.hold(step.start - 1, closer, setupOf());
    expect([plan.poseAt(1.5), plan.poseAt(step.start - 0.5), plan.poseAt(step.start + leadIn)]).toEqual([CAMERA, closer, closer]);
  });

  test('lets the camera go: nowhere until a change moves it again, from where it is then', () => {
    const { facts, step, plan } = changeAfter('1905-01-01');
    plan.shoot(step, step.start, CAMERA, setupOf());
    plan.release();
    expect([plan.following, plan.poseAt(step.start + 5)]).toEqual([false, null]);
    const elsewhere = { ...CAMERA, center: [0.1, 51.52] as [number, number] };
    plan.shoot(step, step.start, elsewhere, setupOf());
    expect(plan.poseAt(step.start)?.center[0]).toBeCloseTo(0.1, 9);
    expect(plan.poseAt(step.start + 1)).toEqual(framingPose(facts, step));
  });
});
