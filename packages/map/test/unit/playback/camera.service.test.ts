import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { Bounds } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import {
  FREE_CAMERA_PRE_SECONDS,
  NO_COVER,
  VIEW_3D_BEARING,
  VIEW_3D_ENTRY_ZOOM,
  VIEW_3D_PITCH,
  VIEW_TILT_MS,
  ZOOM_STEP_MS,
} from '../../../src/planning/camera.constants';
import { CameraPlan } from '../../../src/planning/camera.service';
import type { CameraPose, CameraSetup } from '../../../src/planning/camera.types';
import { fitOf } from '../../../src/planning/mercator.utils';
import { Schedule } from '../../../src/planning/schedule.service';
import { CameraDirector } from '../../../src/playback/camera.service';
import type { CameraSettings } from '../../../src/playback/camera.types';
import { PlayPosition } from '../../../src/playback/position.service';
import type { MapView } from '../../../src/transitMap.types';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import type { FakeMap } from '../../support/fakeMap.types';
import type { Playback } from '../../support/playback.types';
import { asScheduled, playOn, seeAs, standAt } from '../../support/playback.utils';

/** Room the app keeps round what is framed. */
const PADDING = { top: 10, right: 20, bottom: 30, left: 40 };
/** A frame at 60 a second, seconds. */
const FRAME_SECONDS = 1 / 60;
/** A box east of the tiny line's middle, smaller than the frame at street level. */
const BOX: Bounds = [
  [0.01, 51.49],
  [0.05, 51.51],
];

/**
 * Where the stand-in map's camera is.
 *
 * @param fake - The stand-in map.
 * @returns Its pose.
 */
const poseOf = (fake: FakeMap): CameraPose => ({ center: fake.view.center, zoom: fake.view.zoom, bearing: fake.view.bearing, pitch: fake.view.pitch });

/**
 * The camera on a stand-in map and where the tiny network's play stands, each change's camera planned by
 * it on the play's plan, as `Playback` wires them; the play just before red opens B – C – D in 1910,
 * change 1, and the app's clock paused there.
 *
 * @param settings - The props otherwise: following on the flat map at 1×, unless told.
 * @returns The camera, the map, the play, the app's clock, the play's plan, the props, the views it said the map rests at, and the frames.
 */
const directed = (settings: Partial<CameraSettings> = {}) => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const fake = fakeMap();
  // The props the camera reads: changed here as the app would change them.
  const props: CameraSettings = { padding: PADDING, camera: 'follow', drift: false, viewMode: '2d', speed: 1, ...settings };
  const views: MapView[] = [];
  const played = new CameraPlan(facts);
  const camera = new CameraDirector(
    fake.map,
    () => props,
    view => {
      views.push(view);
    },
    () => played,
  );
  const position = new PlayPosition(facts, camera.plannerOf(played), { time: facts.playheads.before(1), viewMode: props.viewMode }, null);
  const playback: Playback = { facts, position, view: props.viewMode };
  const clock = { now: 0, playing: false };
  // A frame as the app's clock and the map's loop run one: the play on at the props' speed while the clock plays, then the camera set for it.
  const frame = () => {
    if (clock.playing) playOn(playback, FRAME_SECONDS * props.speed);
    clock.now += FRAME_SECONDS * 1000;
    camera.show(position.seconds, clock.now, null);
  };
  const frames = (seconds: number) => {
    for (let count = Math.round(seconds / FRAME_SECONDS); count > 0; count--) frame();
  };
  // Where a plan of its own, shot from a pose as a change starts, has the camera: what the camera is set at.
  const planned = (index: number, from: CameraPose) => {
    const step = required(new Schedule(facts, props.viewMode, asScheduled).step(index) ?? undefined, `change ${index}`);
    const setup: CameraSetup = { ...props, frame: { width: fake.view.width, height: fake.view.height, cover: NO_COVER } };
    const plan = new CameraPlan(facts);
    return { plan, leadIn: plan.shoot(step, step.start, from, setup) };
  };
  return { facts, fake, props, views, camera, playback, clock, played, frame, frames, planned };
};

describe('CameraDirector', () => {
  test("sets the camera each frame where its plan has it at the play's time, at once: each change's move planned from where the camera was as it started", () => {
    const { fake, views, playback, clock, frame, frames, planned } = directed();
    const { plan, leadIn } = planned(1, poseOf(fake));
    clock.playing = true;
    for (let count = 0; count < 90; count++) {
      frame();
      expect(poseOf(fake)).toEqual(plan.poseAt(playback.position.seconds));
    }
    expect(playback.position.step?.leadIn).toBe(leadIn);
    expect(fake.moves.every(move => move.kind === 'jump')).toBe(true);
    // At rest, framing the change, it sets nothing more, and says once where the map looks.
    const jumps = fake.moves.length;
    frames(0.5);
    expect(fake.moves).toHaveLength(jumps);
    expect(views).toEqual([{ center: fake.view.center, zoom: fake.view.zoom }]);
  });

  test('holds the camera where it is while the play is paused, its move going on as it plays again', () => {
    const { fake, views, playback, clock, frame, frames, planned } = directed();
    const { plan } = planned(1, poseOf(fake));
    clock.playing = true;
    frames(0.4);
    clock.playing = false;
    const jumps = fake.moves.length;
    frames(1);
    expect(fake.moves).toHaveLength(jumps);
    expect(views).toEqual([{ center: fake.view.center, zoom: fake.view.zoom }]);
    clock.playing = true;
    frame();
    expect(poseOf(fake)).toEqual(plan.poseAt(playback.position.seconds));
  });

  test("lets a hand on the map have the camera, never fought, until a change takes it from where the hand left it; the hand's own move says where it rests", () => {
    const { facts, fake, views, playback, clock, frames, planned } = directed();
    clock.playing = true;
    frames(0.4);
    // A hand takes the map on the camera's way to the change, and leaves it elsewhere.
    fake.view.moving = true;
    const jumps = fake.moves.length;
    frames(0.2);
    Object.assign(fake.view, { center: [0.2, 51.6], zoom: 12, moving: false });
    fake.fire('moveend', { originalEvent: {} });
    frames(3);
    expect(fake.moves).toHaveLength(jumps);
    expect(poseOf(fake)).toMatchObject({ center: [0.2, 51.6], zoom: 12 });
    // Said where it rests once, by the hand's move: never by one of the camera's own, which carries no hand.
    fake.fire('moveend', {});
    expect(views).toEqual([{ center: [0.2, 51.6], zoom: 12 }]);
    // The next change takes the camera from there.
    const handLeft = poseOf(fake);
    standAt(playback, facts.playheads.before(2));
    const { plan } = planned(2, handLeft);
    frames(0.2);
    expect(fake.moves.length).toBeGreaterThan(jumps);
    expect(poseOf(fake)).toEqual(plan.poseAt(playback.position.seconds));
  });

  test('stays where it is once its plan is let go, as the play jumps, until the next change takes it', () => {
    const { facts, fake, playback, clock, played, frames } = directed();
    clock.playing = true;
    frames(0.4);
    played.release();
    const jumps = fake.moves.length;
    frames(3);
    expect(fake.moves).toHaveLength(jumps);
    standAt(playback, facts.playheads.before(2));
    frames(0.2);
    expect(fake.moves.length).toBeGreaterThan(jumps);
  });

  test('leaves the camera be when free: each change waits a beat for nothing', () => {
    const { fake, playback, clock, frames } = directed({ camera: 'free' });
    clock.playing = true;
    frames(0.1);
    expect(playback.position.step?.leadIn).toBeCloseTo(FREE_CAMERA_PRE_SECONDS, 9);
    frames(3);
    expect(fake.moves).toEqual([]);
  });

  test("fits a box on a flight of its own, on the frames' clock, whatever the play does: as close as fits it in the room the app keeps, and beyond", () => {
    const { fake, views, camera, frames } = directed();
    camera.fit(BOX, 13, 800, { right: 110 });
    expect(camera.moving).toBe(true);
    frames(0.4);
    expect(camera.moving).toBe(true);
    expect(views).toEqual([]);
    frames(0.5);
    const framing = required(fitOf(BOX, { width: 1000, height: 600, cover: NO_COVER }, { ...PADDING, right: PADDING.right + 110 }, 13, 0) ?? undefined, 'room');
    expect([camera.moving, poseOf(fake)]).toEqual([false, { ...framing, bearing: 0, pitch: 0 }]);
    expect(views).toEqual([{ center: framing.center, zoom: framing.zoom }]);
    // At once, for none of the time.
    camera.fit(
      [
        [0, 51.5],
        [0.0432, 51.5],
      ],
      14,
      0,
    );
    expect([camera.moving, fake.moves.at(-1)?.kind]).toEqual([false, 'jump']);
    // With no room left to frame it in, the camera stays where it is.
    const still = poseOf(fake);
    camera.fit(BOX, 13, 800, { right: fake.view.width });
    frames(0.9);
    expect([camera.moving, poseOf(fake)]).toEqual([false, still]);
  });

  test('fits a box in 3D tilted, facing the way it faces', () => {
    const { fake, props, camera, frames } = directed({ viewMode: '3d' });
    fake.view.bearing = -30;
    camera.fit(BOX, 13, 0);
    expect([fake.view.pitch, fake.view.bearing]).toEqual([VIEW_3D_PITCH, -30]);
    props.viewMode = '2d';
    camera.fit(BOX, 13, 800);
    frames(0.9);
    expect([fake.view.pitch, fake.view.bearing]).toEqual([0, 0]);
  });

  test('takes the camera from the plan for a move of its own, which stops where it has got to once a change takes the camera', () => {
    const { facts, fake, camera, playback, clock, frames, planned } = directed();
    camera.fit(BOX, 13, 800);
    frames(0.3);
    const partWay = poseOf(fake);
    standAt(playback, facts.playheads.before(1));
    clock.playing = true;
    const { plan } = planned(1, partWay);
    frames(FRAME_SECONDS);
    expect(camera.moving).toBe(false);
    expect(poseOf(fake)).toEqual(plan.poseAt(playback.position.seconds));
  });

  test('sets the camera where a film has it at its time, at once, a move of its own let go, and once only for the same pose', () => {
    const { fake, camera, playback, clock, frames } = directed();
    camera.fit(BOX, 13, 800);
    frames(0.3);
    const filmed: CameraPose = { center: [0.02, 51.5], zoom: 12, bearing: 30, pitch: 40 };
    camera.show(playback.position.seconds, clock.now, filmed);
    expect([camera.moving, poseOf(fake)]).toEqual([false, filmed]);
    const jumps = fake.moves.length;
    camera.show(playback.position.seconds, clock.now + 16, filmed);
    expect(fake.moves).toHaveLength(jumps);
    // A hand on the map does not stop it: the frame is the film's.
    fake.view.moving = true;
    const later: CameraPose = { ...filmed, zoom: 12.5 };
    camera.show(playback.position.seconds, clock.now + 32, later);
    expect(poseOf(fake)).toEqual(later);
  });

  test('steps in and out about the centre, jumps to a view at once, and comes to a point at least so close', () => {
    const { fake, camera, frames } = directed();
    camera.zoomIn();
    frames(ZOOM_STEP_MS / 1000 + 0.05);
    expect(poseOf(fake)).toEqual({ center: [0, 51.5], zoom: 11, bearing: 0, pitch: 0 });
    camera.zoomOut();
    frames(ZOOM_STEP_MS / 1000 + 0.05);
    expect(poseOf(fake)).toEqual({ center: [0, 51.5], zoom: 10, bearing: 0, pitch: 0 });
    camera.jumpTo({ center: [0.02, 51.5], zoom: 13 });
    expect([camera.moving, poseOf(fake)]).toEqual([false, { center: [0.02, 51.5], zoom: 13, bearing: 0, pitch: 0 }]);
    camera.easeTo([0.03, 51.5], 15, 500);
    frames(0.55);
    expect(poseOf(fake)).toEqual({ center: [0.03, 51.5], zoom: 15, bearing: 0, pitch: 0 });
    // Closer already, it stays as close.
    camera.easeTo([0.01, 51.5], 12, 0);
    expect(poseOf(fake)).toEqual({ center: [0.01, 51.5], zoom: 15, bearing: 0, pitch: 0 });
  });

  test('turns the view on a move of its own, into 3D down to where the buildings stand, a little from the side, and back flat facing north', () => {
    const { fake, props, camera, frames } = directed();
    props.viewMode = '3d';
    expect(camera.turn(null, 0)).toBeNull();
    frames(VIEW_TILT_MS / 1000 + 0.05);
    expect([camera.moving, poseOf(fake)]).toEqual([false, { center: [0, 51.5], zoom: VIEW_3D_ENTRY_ZOOM, bearing: VIEW_3D_BEARING, pitch: VIEW_3D_PITCH }]);
    props.viewMode = '2d';
    camera.turn(null, 0);
    frames(VIEW_TILT_MS / 1000 + 0.05);
    expect(poseOf(fake)).toEqual({ center: [0, 51.5], zoom: VIEW_3D_ENTRY_ZOOM, bearing: 0, pitch: 0 });
  });

  test('turned on its way to a change, plans it again as now seen and joins the plan as it tilts: the change waits for it', () => {
    const { fake, props, camera, playback, clock, frames } = directed();
    const { position } = playback;
    const elapsed = () => position.seconds - required(position.step ?? undefined, 'the change playing').start;
    clock.playing = true;
    frames(0.3);
    props.viewMode = '3d';
    seeAs(playback, '3d');
    const leadIn = required(camera.turn(position.step, position.seconds) ?? undefined, 'a lead-in');
    position.retimeLeadIn(leadIn);
    expect(leadIn).toBeGreaterThan(elapsed());
    expect(camera.moving).toBe(true);
    frames(VIEW_TILT_MS / 1000 + 0.05);
    expect([camera.moving, fake.view.pitch]).toEqual([false, VIEW_3D_PITCH]);
    expect(position.phase).toBe(elapsed() < leadIn ? 'pre' : 'draw');
  });

  test("covers the map's edges with what is drawn staying where it is, and a camera following playback goes on in the room they leave", () => {
    const { fake, camera, playback, clock, frames } = directed();
    const cover = { top: 0, right: 300, bottom: 0, left: 0 };
    const middle = fake.map.unproject([350, 300]);
    expect(camera.cover(cover, null, 0)).toBeNull();
    expect([fake.view.center, fake.view.cover]).toEqual([middle, cover]);
    clock.playing = true;
    frames(0.3);
    const leadIn = camera.cover({ top: 0, right: 0, bottom: 0, left: 0 }, playback.position.step, playback.position.seconds);
    expect(leadIn).toBeGreaterThan(0);
  });

  test('opens under the panels: a view linked to where it is, its padding set; else the centre moved into the room they leave', () => {
    const cover = { top: 50, right: 0, bottom: 0, left: 200 };
    const linked = directed();
    linked.camera.open({ center: [0, 51.5], zoom: 10 }, cover);
    expect([linked.fake.view.center, linked.fake.view.cover, linked.fake.moves]).toEqual([[0, 51.5], cover, []]);
    const fitted = directed();
    const middle = fitted.fake.map.unproject([600, 325]);
    fitted.camera.open(undefined, cover);
    expect([fitted.fake.view.center, fitted.fake.view.cover]).toEqual([middle, cover]);
  });
});
