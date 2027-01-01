import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp, YEAR_MS, yearOf } from '@raillineage/utils/date.utils';
import { boundsOf } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { CLOSE_UP_ZOOM, FREE_CAMERA_PRE_SECONDS, NO_COVER, OPENING_MAX_ZOOM, VIEW_3D_PITCH, VIEW_TILT_MS } from '../../../src/planning/camera.constants';
import type { CameraPose } from '../../../src/planning/camera.types';
import { framingOf, openingPaddingOf, seenAs, standingAfter } from '../../../src/planning/camera.utils';
import { Film } from '../../../src/planning/film.service';
import type { FilmShot, ShotMove, ShotSeen } from '../../../src/planning/film.types';
import { fitOf } from '../../../src/planning/mercator.utils';
import { CAMERA_PRE_SECONDS, FAST_YEARS_PER_SECOND, SLOW_YEARS_PER_SECOND } from '../../../src/planning/schedule.constants';
import { stepTimingOf } from '../../../src/planning/schedule.utils';
import type { OverlayRequest, ViewMode } from '../../../src/transitMap.types';

/** Room kept round what the camera frames. */
const PADDING = { top: 60, right: 60, bottom: 60, left: 60 };
/** The frame a film is made for. */
const SIZE = { width: 1920, height: 1080 };
/** What its camera frames into: the whole frame, nothing over it. */
const FRAME = { ...SIZE, cover: NO_COVER };
/** Seen flat, the camera free. */
const FLAT: ShotSeen = { viewMode: '2d', camera: 'free', drift: false, padding: PADDING };

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });

/**
 * A shot playing a network from where playing it starts to its end.
 *
 * @param facts - The network.
 * @param seen - How it is seen otherwise: flat, its camera free, unless told.
 * @param speed - How fast.
 * @returns The shot.
 */
const playing = (facts: NetworkFacts, seen: Partial<ShotSeen> = {}, speed = 1): FilmShot => ({
  facts,
  shows: { plays: facts.playheads.start(), speed },
  seen: { ...FLAT, ...seen },
  overlay: null,
});

/**
 * A shot holding a network as it ends.
 *
 * @param facts - The network.
 * @param seconds - For how long.
 * @param move - Its camera's own move first, if any.
 * @param seen - How it is seen otherwise: flat, its camera free, unless told.
 * @param overlay - What is over it.
 * @returns The shot.
 */
const holding = (
  facts: NetworkFacts,
  seconds: number,
  move: ShotMove | null = null,
  seen: Partial<ShotSeen> = {},
  overlay: OverlayRequest | null = null,
): FilmShot => ({
  facts,
  shows: { holds: facts.playheads.end(), seconds, move },
  seen: { ...FLAT, ...seen },
  overlay,
});

/**
 * How long a network's changes take at 1×, the camera free: each its beat, its drawing and its hold.
 *
 * @param facts - The network.
 * @param view - How it is seen.
 * @returns The seconds.
 */
const changesSeconds = (facts: NetworkFacts, view: ViewMode) => {
  let seconds = 0;
  for (const change of facts.changes()) {
    const timing = stepTimingOf(facts.changeOnMap(change.index), view);
    seconds += FREE_CAMERA_PRE_SECONDS + timing.drawSeconds + timing.holdSeconds;
  }
  return seconds;
};

/**
 * Expects a pose to be another, to within a rounding.
 *
 * @param pose - The pose.
 * @param expected - What it should be.
 */
const expectPose = (pose: CameraPose, expected: CameraPose) => {
  expect(pose.center[0]).toBeCloseTo(expected.center[0], 9);
  expect(pose.center[1]).toBeCloseTo(expected.center[1], 9);
  for (const key of ['zoom', 'bearing', 'pitch'] as const) expect(pose[key]).toBeCloseTo(expected[key], 6);
};

describe('Film', () => {
  test("plays a shot from where playing starts to the end: its camera free, every change, its beat, drawing and hold, and the clock's run between their dates, fast through quiet years and slower into a change", () => {
    const facts = asBuilt();
    const years = (facts.playheads.end().time - facts.playheads.start().time) / YEAR_MS;
    const changes = changesSeconds(facts, '2d');
    const { length } = new Film([playing(facts)], SIZE);
    expect(length).toBeGreaterThanOrEqual(changes + years / FAST_YEARS_PER_SECOND);
    expect(length).toBeLessThan(changes + years / SLOW_YEARS_PER_SECOND);
  });

  test('plays a shot at its speed, its play as long over it', () => {
    const facts = asBuilt();
    expect(new Film([playing(facts, {}, 4)], SIZE).length).toBeCloseTo(new Film([playing(facts)], SIZE).length / 4, 9);
  });

  test('lasts longer in 3D, where a stretch grows more slowly', () => {
    const facts = asBuilt();
    expect(new Film([playing(facts, { viewMode: '3d' })], SIZE).length - new Film([playing(facts)], SIZE).length).toBeCloseTo(
      changesSeconds(facts, '3d') - changesSeconds(facts, '2d'),
      6,
    );
  });

  test("following, each change waits for the camera's move to it, a second where a free camera waits a beat; one it frames already, a beat", () => {
    const facts = asBuilt();
    const framed = facts.changes().filter(({ index }) => boundsOf(framingOf(facts.changeOnMap(index), facts).points) !== null).length;
    const following = new Film([playing(facts, { camera: 'follow' })], SIZE).length;
    const moves = (following - new Film([playing(facts)], SIZE).length) / (CAMERA_PRE_SECONDS - FREE_CAMERA_PRE_SECONDS);
    expect(moves).toBeCloseTo(Math.round(moves), 6);
    expect(Math.round(moves)).toBeGreaterThan(0);
    // Blue's spell away and its return frame the same stretch: the camera is there already for the return.
    expect(Math.round(moves)).toBeLessThan(framed);
  });

  test("opens where the map opens on its first shot's network, lying flat facing north, the whole of it fitted in the room the map keeps as it opens", () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 1)], SIZE);
    const opening = fitOf(required(facts.extent ?? undefined, 'its extent'), FRAME, openingPaddingOf(PADDING, NO_COVER), OPENING_MAX_ZOOM, 0);
    expect(film.poseAt(0)).toEqual({ ...required(opening ?? undefined, 'room for it'), bearing: 0, pitch: 0 });
    expect(film.poseAt(1)).toEqual(film.poseAt(0));
  });

  test("holds a moment for its seconds, the camera on its own move over its time, then where that ends: down to a station at street level, keeping the view's tilt, or drawn back to frame the whole network", () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 2, { closesUp: stationId('c'), ms: 1000 }), holding(facts, 3, { frames: 'network', ms: 2000 })], SIZE);
    const closeUp: CameraPose = { center: facts.coordinateOf(stationId('c')), zoom: CLOSE_UP_ZOOM, bearing: 0, pitch: 0 };
    expect(film.poseAt(0.5).zoom).toBeLessThan(CLOSE_UP_ZOOM);
    expect([film.poseAt(1), film.poseAt(1.9)]).toEqual([closeUp, closeUp]);
    expectPose(film.poseAt(2), closeUp);
    const whole = {
      ...required(fitOf(required(facts.extent ?? undefined, 'its extent'), FRAME, PADDING, Infinity, 0) ?? undefined, 'room'),
      bearing: 0,
      pitch: 0,
    };
    expect(film.poseAt(3).zoom).toBeLessThan(CLOSE_UP_ZOOM);
    expect([film.poseAt(4), film.poseAt(5)]).toEqual([whole, whole]);
    // Down to a station at once.
    expect(new Film([holding(facts, 1, { closesUp: stationId('c'), ms: 0 })], SIZE).poseAt(0)).toEqual(closeUp);
  });

  test("turns where the camera is as the map is seen another way, over the map's turn, a held shot with no move of its own: into 3D tilted from the side, back flat facing north", () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 1), holding(facts, 2, null, { viewMode: '3d' }), holding(facts, 2)], SIZE);
    const tilted = seenAs(film.poseAt(0), '3d');
    const turning = film.poseAt(1 + VIEW_TILT_MS / 2000).pitch;
    expect([turning > 0, turning < VIEW_3D_PITCH]).toEqual([true, true]);
    expect(film.poseAt(1 + VIEW_TILT_MS / 1000)).toEqual(tilted);
    expect(film.poseAt(3 + VIEW_TILT_MS / 1000)).toEqual(seenAs(tilted, '2d'));
  });

  test('takes each shot up where the one before left the camera, never a jump: a play where its last change left it, drifting, then held still', () => {
    const facts = asBuilt();
    const seen = { viewMode: '3d', camera: 'follow', drift: true } as const;
    const film = new Film(
      [
        holding(facts, 2, { closesUp: stationId('a'), ms: 1000 }, seen),
        playing(facts, seen, 8),
        holding(facts, 3, null, seen),
        holding(facts, 3, { frames: 'network', ms: 2000 }),
      ],
      SIZE,
    );
    for (const index of [1, 2, 3]) expectPose(film.poseAt(film.startOf(index)), film.poseAt(film.startOf(index) - 1e-9));
    // Drifting as the play ends; held, no more.
    expect(film.poseAt(film.startOf(2) - 0.5).bearing).not.toBeCloseTo(film.poseAt(film.startOf(2)).bearing, 6);
    expect(film.poseAt(film.startOf(2) + 1)).toEqual(film.poseAt(film.startOf(2)));
  });

  test('has each change it plays, in film seconds: when its step starts, when it draws, where its play has it, and when it ends, the stations it brings on coming as it draws', () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 2), playing(facts, {}, 2)], SIZE);
    const schedule = required(film.scheduleAt(film.startOf(1)) ?? undefined, "the play's schedule");
    const stepAt = (seconds: number) => schedule.pointAt(film.propsAt(seconds).time as number).step;
    expect(film.steps.map(step => step.change.index)).toEqual(facts.changes().map(change => change.index));
    for (const step of film.steps) {
      expect(step.start).toBeGreaterThanOrEqual(film.startOf(1));
      expect(stepAt(step.drawStart + 1e-6)).toMatchObject({ index: step.change.index, phase: 'draw' });
      expect(stepAt(step.drawStart - 1e-6)?.phase).not.toBe('draw');
      expect(stepAt(step.end - 1e-6)).toMatchObject({ index: step.change.index, phase: 'hold' });
      expect(step.arrivals.every(arrival => arrival >= step.drawStart && arrival <= step.end)).toBe(true);
    }
    // Red's first stretch brings A and B on; its next, D, which it reaches through C, not yet a stop on it.
    expect(film.steps.map(step => step.arrivals.length).slice(0, 2)).toEqual([2, 1]);
  });

  test("plays a shot from where it is given: a plan from today, where it starts, or a change from just before it, on its date; the changes from there on alone, each at its time, to the play's end", () => {
    const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });
    const facts = asBuilt();
    for (const [shown, plays] of [
      [planned, planned.playheads.start()],
      [facts, facts.playheads.before(2)],
    ] as const) {
      const film = new Film([holding(shown, 2), { facts: shown, shows: { plays, speed: 2 }, seen: FLAT, overlay: null }], SIZE);
      const schedule = required(film.scheduleAt(film.startOf(1)) ?? undefined, "the play's schedule");
      const stepAt = (seconds: number) => schedule.pointAt(film.propsAt(seconds).time as number).step;
      expect(film.steps.map(step => step.change.index)).toEqual(
        shown
          .changes()
          .map(change => change.index)
          .filter(index => index >= plays.cursor),
      );
      for (const step of film.steps) expect(stepAt(step.drawStart + 1e-6)).toMatchObject({ index: step.change.index, phase: 'draw' });
      expect(film.propsAt(film.length).time).toBeCloseTo(schedule.length, 9);
    }
  });

  test('turns the clock to each new year as it plays, in film seconds: a year on from just before', () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 2), playing(facts, {}, 2)], SIZE);
    const schedule = required(film.scheduleAt(film.startOf(1)) ?? undefined, "the play's schedule");
    const yearAt = (seconds: number) => yearOf(schedule.pointAt(film.propsAt(seconds).time as number).clock);
    const first = yearOf(facts.playheads.start().time);
    const years = yearOf(facts.playheads.end().time) - first;
    expect(film.years.map(seconds => yearAt(seconds + 1e-6))).toEqual(Array.from({ length: years }, (_, place) => first + 1 + place));
    for (const seconds of film.years) expect(yearAt(seconds - 1e-6)).toBe(yearAt(seconds + 1e-6) - 1);
  });

  test('stands the buildings up as the map tilts into 3D and lays them down as it lies flat, over its turn, eased as it is, from wherever they stood; up from the start for a film that opens in 3D', () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 2), holding(facts, 0.6, null, { viewMode: '3d' }), holding(facts, 3)], SIZE);
    expect(film.standingAt(1)).toBe(0);
    expect(film.standingAt(2.3)).toBeCloseTo(standingAfter(0, 1, 300), 9);
    // Laid down from as far as they had risen.
    const risen = standingAfter(0, 1, 600);
    expect(film.standingAt(2.6)).toBeCloseTo(risen, 9);
    expect(film.standingAt(3.2)).toBeCloseTo(standingAfter(risen, 0, 600), 9);
    expect([film.standingAt(2.6 + VIEW_TILT_MS / 1000), film.standingAt(9)]).toEqual([0, 0]);
    // Rising on across a shot that sees the map as the one before.
    const rising = new Film([holding(facts, 2), holding(facts, 0.3, null, { viewMode: '3d' }), holding(facts, 2, null, { viewMode: '3d' })], SIZE);
    expect(rising.standingAt(2.6)).toBeCloseTo(standingAfter(0, 1, 600), 9);
    expect(new Film([holding(facts, 1, null, { viewMode: '3d' })], SIZE).standingAt(0)).toBe(1);
  });

  test("gives the map's props at a time, its shot's: its network, the moment it holds or where its play stands, how it is seen, what is over it, its play's speed, and the film there", () => {
    const facts = asBuilt();
    const planned = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });
    const overlay: OverlayRequest = { kind: 'coverage', metres: 800 };
    const film = new Film([holding(facts, 2, null, {}, overlay), playing(planned, { viewMode: '3d', camera: 'follow' }, 4)], SIZE);
    expect(film.propsAt(1)).toEqual({ facts, time: facts.playheads.end(), ...FLAT, overlay, cover: NO_COVER, speed: 1, film: { film, seconds: 1 } });
    expect(film.scheduleAt(1)).toBeNull();
    const schedule = required(film.scheduleAt(3) ?? undefined, "the play's schedule");
    expect(film.propsAt(3)).toEqual({
      facts: planned,
      time: schedule.timeOf(planned.playheads.start()) + 4,
      ...FLAT,
      viewMode: '3d',
      camera: 'follow',
      overlay: null,
      cover: NO_COVER,
      speed: 4,
      film: { film, seconds: 3 },
    });
    // Held to it.
    expect([film.propsAt(-1).film?.seconds, film.propsAt(film.length + 5).film?.seconds]).toEqual([0, film.length]);
  });

  test('has the shot at a time by its place, each from its start to its end; one of no length at no time but the end', () => {
    const facts = asBuilt();
    const film = new Film([holding(facts, 2), holding(facts, 0), holding(facts, 1), holding(facts, 0)], SIZE);
    expect([-1, 0, 1.99, 2, 2.5, 3, 9].map(seconds => film.indexAt(seconds))).toEqual([0, 0, 0, 2, 2, 3, 3]);
    expect([film.length, film.startOf(2), film.secondsOf(2), film.startOf(3)]).toEqual([3, 2, 1, 3]);
    expect(() => film.startOf(4)).toThrow("Missing the film's shot 4");
    expect(() => new Film([], SIZE)).toThrow("Missing a film's first shot");
  });
});
