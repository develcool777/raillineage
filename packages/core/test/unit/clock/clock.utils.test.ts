import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { scheduleOf } from '@raillineage/map/testing/schedule';
import type { PlaySchedule } from '@raillineage/map/transitMap.types';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { dayOf, toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { MAX_FRAME_SECONDS, MAX_TILE_WAIT_SECONDS } from '../../../src/clock/clock.constants';
import type { ClockFrame, PlayClock } from '../../../src/clock/clock.types';
import { clockAt, clockMoved, clockOn, clockPlayed, clockSeen, clockSkipped } from '../../../src/clock/clock.utils';

const today = toTimestamp('2026-01-01');
const asBuilt = () => NetworkFacts.create(asCity(tinyNetwork()), { today });
const withPlan = () => NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today });

/** A frame at 60 a second, at 1×, the map's tiles not asked about. */
const FRAME: ClockFrame = { seconds: 1 / 60, speed: 1 };

/**
 * Where a clock stands on a schedule: in the history, and the change playing there.
 *
 * @param schedule - The map's schedule.
 * @param clock - The clock.
 * @returns Its playhead there, and the step there.
 */
const placeOf = (schedule: PlaySchedule, clock: PlayClock) => {
  const seconds = schedule.timeOf(clock.at);
  return { playhead: schedule.playheadAt(seconds), step: schedule.pointAt(seconds).step };
};

/**
 * Plays a clock frame by frame, as an app's frames do, while a condition holds and its play goes on.
 *
 * @param facts - The network.
 * @param clock - The clock.
 * @param schedule - The map's schedule.
 * @param going - Whether to play another frame.
 * @param frame - Each frame.
 * @returns The clock, the frames played, and whether its play ended.
 */
const playWhile = (facts: NetworkFacts, clock: PlayClock, schedule: PlaySchedule, going: (played: PlayClock) => boolean, frame = FRAME) => {
  let played = clock;
  let ended = false;
  let frames = 0;
  for (; frames < 20_000 && !ended && going(played); frames++) {
    const moved = clockMoved(facts, played, schedule, frame);
    played = moved.clock;
    ended = moved.ended;
  }
  return { clock: played, frames, ended };
};

/**
 * The first change of a plan built on the network.
 *
 * @param facts - The network, a plan built on it.
 * @returns Its place in the history.
 */
const firstPlanned = (facts: NetworkFacts): number =>
  required(
    facts.changes().find(change => change.time === null),
    'a planned change',
  ).index;

describe('ClockUtils', () => {
  describe('clockAt', () => {
    test('stands at a playhead and says it: today, where the network rests, the moment it names, its size there; paused, nothing playing', () => {
      const facts = asBuilt();
      const now = facts.playheads.today();
      expect(clockAt(facts, now)).toEqual({
        at: now,
        playing: false,
        step: null,
        waited: null,
        time: { ...now, atToday: true, atRest: true, inPlan: false, moment: { day: today }, stats: facts.asOf(now).stats() },
      });
    });

    test('plays the change drawn in part where it stands, from there if asked, the network counted there as far as it is drawn', () => {
      const facts = asBuilt();
      const clock = clockAt(facts, facts.playheads.after(1, 0.5), true);
      expect([clock.step, clock.playing, clock.time.atRest]).toEqual([1, true, false]);
      expect(clock.time.stats.km).toBeGreaterThan(facts.asOf(facts.playheads.before(1)).stats().km);
      expect(clock.time.stats.km).toBeLessThan(facts.asOf(facts.playheads.after(2)).stats().km);
      expect(clockAt(facts, facts.playheads.after(2)).step).toBeNull();
    });

    test("names a plan's moment by how far through its changes, in the plan once one draws, not at today, and holds a playhead to the history", () => {
      const facts = withPlan();
      const first = firstPlanned(facts);
      expect(clockAt(facts, facts.playheads.after(first, 0.5)).time).toMatchObject({
        inPlan: true,
        moment: { day: null, partway: { done: 0, progress: 0.5 } },
      });
      expect(clockAt(facts, facts.playheads.today()).time.inPlan).toBe(false);
      expect(clockAt(facts, { cursor: 99, time: 0, progress: 0 }).at).toEqual(facts.playheads.end());
    });

    test('keeps where a clock on the same network said it stood before, while that says the same', () => {
      const facts = asBuilt();
      const before = clockAt(facts, facts.playheads.on(toTimestamp('1901-01-01')));
      expect(clockAt(facts, facts.playheads.on(toTimestamp('1901-01-01') + 1000), false, before.time).time).toBe(before.time);
      expect(clockAt(facts, facts.playheads.on(toTimestamp('1901-01-02')), false, before.time).time).not.toBe(before.time);
    });
  });

  describe('clockOn', () => {
    test("stands at a time on a schedule as a clock played there from before does: the change playing there named from its camera's beat on; from nothing, paused", () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const before = clockAt(facts, facts.playheads.before(1), true);
      const played = clockMoved(facts, before, schedule, FRAME).clock;
      const seconds = schedule.timeOf(played.at);
      expect([clockOn(facts, schedule, seconds, before), played.step]).toEqual([played, 1]);
      expect(clockOn(facts, schedule, seconds, null)).toEqual({ ...played, playing: false });
      // Drawing, the network counted as far as it is drawn.
      const drawing = playWhile(facts, played, schedule, clock => placeOf(schedule, clock).step?.phase !== 'draw').clock;
      expect(clockOn(facts, schedule, schedule.timeOf(drawing.at), null).time.stats).toEqual(facts.asOf(schedule.playheadAt(drawing.at as number)).stats());
    });

    test('keeps what a clock said before while it says the same, as it plays or not, and how long it held a change for the tiles', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const waited = { change: 1, seconds: 0.5 };
      const before = { ...clockOn(facts, schedule, schedule.timeOf(facts.playheads.on(toTimestamp('1901-01-01'))), null), playing: true, waited };
      const later = clockOn(facts, schedule, (before.at as number) + 1e-4, before);
      expect([later.time === before.time, later.playing, later.waited]).toEqual([true, true, waited]);
    });

    test('stands at the end afresh, paused, at it or past it', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const playing = clockAt(facts, facts.playheads.before(1), true);
      expect([clockOn(facts, schedule, schedule.length, playing), clockOn(facts, schedule, schedule.length + 9, null)]).toEqual([
        clockAt(facts, facts.playheads.end()),
        clockAt(facts, facts.playheads.end()),
      ]);
    });
  });

  describe('clockMoved', () => {
    test('stands still paused, and for a frame of no time', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const paused = clockAt(facts, facts.playheads.on(toTimestamp('1905-01-01')));
      expect(clockMoved(facts, paused, schedule, FRAME)).toEqual({ clock: paused, ended: false });
      const playing = { ...paused, playing: true };
      expect(clockMoved(facts, playing, schedule, { ...FRAME, seconds: 0 }).clock).toBe(playing);
    });

    test('plays on by each frame at its speed through the schedule, a long frame no further than `MAX_FRAME_SECONDS`', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const clock = clockAt(facts, facts.playheads.on(toTimestamp('1901-01-01')), true);
      const from = schedule.timeOf(clock.at);
      expect(clockMoved(facts, clock, schedule, { seconds: 0.016, speed: 2 }).clock.at).toBeCloseTo(from + 0.032, 9);
      expect(clockMoved(facts, clock, schedule, { seconds: 3, speed: 2 }).clock.at).toBeCloseTo(from + 2 * MAX_FRAME_SECONDS, 9);
    });

    test("names the change playing from its camera's beat on, and none once it is done", () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const before = clockAt(facts, facts.playheads.before(1), true);
      const started = clockMoved(facts, before, schedule, FRAME).clock;
      expect([before.step, started.step, placeOf(schedule, started).step?.phase]).toEqual([null, 1, 'pre']);
      const done = playWhile(facts, started, schedule, played => played.step === 1).clock;
      expect([done.step, done.time.cursor]).toEqual([null, 2]);
    });

    test('waits at each change for its camera as long as its move there is planned, as the play gets to its start (`Schedule.reach`)', () => {
      const facts = asBuilt();
      const beatFrames = (leadIn: number) => {
        const schedule = scheduleOf(facts, '2d', () => leadIn);
        const started = clockMoved(facts, clockAt(facts, facts.playheads.before(1), true), schedule, FRAME).clock;
        return playWhile(facts, started, schedule, played => placeOf(schedule, played).step?.phase === 'pre').frames;
      };
      // A second longer at 60 frames a second.
      expect(beatFrames(2) - beatFrames(1)).toBeCloseTo(60, -1);
    });

    test('says where it stands anew only once that says something new: another day between changes, another hundredth of one', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      // Nine quiet years before red reaches C and D: the clock at its fastest, four years a second.
      const quiet = clockAt(facts, facts.playheads.on(toTimestamp('1901-01-01')), true);
      const moments = { seconds: 5e-4, speed: 1 };
      const sameDay = clockMoved(facts, quiet, schedule, moments).clock;
      expect([sameDay.at === quiet.at, sameDay.time === quiet.time]).toEqual([false, true]);
      const nextDay = playWhile(facts, sameDay, schedule, played => played.time === quiet.time, moments).clock;
      expect(dayOf(nextDay.time.time)).toBe(toTimestamp('1901-01-02'));
      const drawing = clockAt(facts, facts.playheads.after(1, 0.5), true);
      const nudged = clockMoved(facts, drawing, schedule, { seconds: 1e-4, speed: 1 }).clock;
      expect(nudged.time).toBe(drawing.time);
      const further = playWhile(facts, nudged, schedule, played => played.time === drawing.time).clock;
      expect(facts.playheads.hundredths(further.time.progress)).toBe(51);
    });

    test('holds a change as its camera arrives while the tiles there load, `MAX_TILE_WAIT_SECONDS` at most, then plays on; never where tiles are not asked about', () => {
      const facts = asBuilt();
      /**
       * Frames from a change's start until it draws, the tiles loaded from a frame on.
       *
       * @param loadedFrom - The frame from which they are loaded; none to leave them unasked.
       * @returns The frames.
       */
      const framesToDraw = (loadedFrom?: number) => {
        const schedule = scheduleOf(facts);
        let clock = clockAt(facts, facts.playheads.before(1), true);
        let frames = 0;
        for (; frames < 1000 && placeOf(schedule, clock).step?.phase !== 'draw'; frames++) {
          const asked = loadedFrom === undefined ? {} : { tilesLoaded: frames >= loadedFrom };
          clock = clockMoved(facts, clock, schedule, { ...FRAME, ...asked }).clock;
        }
        return frames;
      };
      const drawn = framesToDraw(0);
      expect(framesToDraw()).toBe(drawn);
      // Never loaded: held its longest, then on.
      expect(framesToDraw(Infinity) - drawn).toBeCloseTo(MAX_TILE_WAIT_SECONDS * 60, -1);
      // Loaded half a second late: held about that.
      const late = framesToDraw(drawn + 30) - drawn;
      expect(late).toBeGreaterThan(0);
      expect(late).toBeLessThanOrEqual(31);
    });

    test('holds a change for its tiles `MAX_TILE_WAIT_SECONDS` exactly, not a frame more, its play going on', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      // Frames of 1/32 s add up exactly.
      const frame: ClockFrame = { seconds: 1 / 32, speed: 1, tilesLoaded: false };
      let clock = clockAt(facts, facts.playheads.before(1), true);
      let held = 0;
      for (let frames = 0; frames < 1000 && placeOf(schedule, clock).step?.phase !== 'draw'; frames++) {
        const moved = clockMoved(facts, clock, schedule, frame);
        expect(moved.ended).toBe(false);
        if (moved.clock.at === clock.at) held++;
        clock = moved.clock;
      }
      expect(held).toBe(MAX_TILE_WAIT_SECONDS * 32);
    });

    test("holds a change for its tiles on the frame that would take it past its camera's beat at the frame's speed", () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const started = clockMoved(facts, clockAt(facts, facts.playheads.before(1), true), schedule, FRAME).clock;
      const seconds = schedule.timeOf(started.at);
      const { elapsed, step } = schedule.pointAt(seconds);
      const draws = seconds - elapsed + required(step ?? undefined, 'the change playing').leadIn;
      // A sixtieth of a second at 2× goes a thirtieth on: from a fiftieth short of where the change draws, past it.
      const close = { ...started, at: draws - 0.02 };
      const fast: ClockFrame = { seconds: 1 / 60, speed: 2, tilesLoaded: false };
      expect(clockMoved(facts, close, schedule, fast)).toEqual({ clock: { ...close, waited: { change: 1, seconds: 1 / 60 } }, ended: false });
      expect(placeOf(schedule, clockMoved(facts, close, schedule, { ...fast, tilesLoaded: true }).clock).step?.phase).toBe('draw');
    });

    test('stands at the end once its play gets there, paused, however the map is seen, and ends once', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const last = facts.changes().length - 1;
      const played = playWhile(facts, clockAt(facts, facts.playheads.before(last), true), schedule, () => true, { seconds: 1, speed: 4 });
      expect(played.ended).toBe(true);
      expect(played.clock).toEqual(clockAt(facts, facts.playheads.end()));
      expect(clockMoved(facts, played.clock, schedule, FRAME)).toEqual({ clock: played.clock, ended: false });
    });

    test("is in a plan from the camera's beat before its first change on, which its playhead does not tell", () => {
      const facts = withPlan();
      const first = firstPlanned(facts);
      const beat = clockMoved(facts, clockAt(facts, facts.playheads.before(first), true), scheduleOf(facts), FRAME).clock;
      expect([beat.step, beat.time.inPlan, facts.playheads.inPlan(beat.time)]).toEqual([first, true, false]);
    });
  });

  describe('clockPlayed', () => {
    test('plays on from where it stands; from the start once at the end', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const paused = clockAt(facts, facts.playheads.on(toTimestamp('1950-01-01')));
      expect(clockPlayed(facts, paused, schedule)).toEqual({ ...paused, playing: true });
      expect(clockPlayed(facts, clockAt(facts, facts.playheads.end()), schedule)).toEqual(clockAt(facts, facts.playheads.start(), true));
    });
  });

  describe('clockSkipped', () => {
    test('skips to where the next change draws, its camera there; from inside it to its end; nowhere once all have played', () => {
      const facts = asBuilt();
      const schedule = scheduleOf(facts);
      const next = clockSkipped(facts, clockAt(facts, facts.playheads.on(toTimestamp('1905-01-01'))), schedule);
      expect([next.clock.step, placeOf(schedule, next.clock).step?.phase, next.clock.time.progress, next.ended]).toEqual([1, 'draw', 0, false]);
      const done = clockSkipped(facts, next.clock, schedule).clock;
      expect([done.step, done.time.cursor]).toEqual([null, 2]);
      const last = facts.changes().length;
      const played = clockAt(facts, facts.playheads.after(last));
      expect(clockSkipped(facts, played, schedule)).toEqual({ clock: played, ended: false });
    });

    test('ends a play it skips to the end of, stood there paused', () => {
      const facts = withPlan();
      const last = facts.changes().length - 1;
      const skipped = clockSkipped(facts, clockAt(facts, facts.playheads.after(last, 0.5), true), scheduleOf(facts));
      expect(skipped).toEqual({ clock: clockAt(facts, facts.playheads.end()), ended: true });
    });
  });

  describe('clockSeen', () => {
    test('stands where it stood as the map is seen another way: seconds where the same place is on the schedule seen so, a playhead as it is', () => {
      const facts = asBuilt();
      const flat = scheduleOf(facts);
      const drawing = clockMoved(facts, clockAt(facts, facts.playheads.after(1, 0.4), true), flat, FRAME).clock;
      const seen = clockSeen(drawing, flat, '3d');
      const tilted = scheduleOf(facts, '3d');
      const { playhead } = placeOf(flat, drawing);
      expect(placeOf(tilted, seen).playhead).toEqual({ ...playhead, progress: expect.closeTo(playhead.progress, 9) });
      // Drawn more slowly in 3D: the same place later on its schedule.
      expect(tilted.timeOf(seen.at)).toBeGreaterThan(flat.timeOf(drawing.at));
      // Nothing to work out: the same clock.
      const jumped = clockAt(facts, facts.playheads.after(1, 0.4));
      expect(clockSeen(jumped, flat, '3d')).toBe(jumped);
      expect(clockSeen(drawing, flat, '2d')).toBe(drawing);
    });
  });
});
