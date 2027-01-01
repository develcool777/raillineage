import { NetworkFacts } from '@raillineage/engine/facts.service';
import { datedCountOf } from '@raillineage/engine/testing/facts';
import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { City } from '@raillineage/parser/city.types';
import { readCity, storedCities } from '@raillineage/parser/stored.utils';
import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { YEAR_MS, toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { PULSE_SECONDS } from '../../../src/layers/ids.constants';
import { CAMERA_PRE_SECONDS, FAST_YEARS_PER_SECOND, SLOW_YEARS_PER_SECOND } from '../../../src/planning/schedule.constants';
import { stepTimingOf } from '../../../src/planning/schedule.utils';
import { Player } from '../../../src/playback/player.service';
import type { PlayerSettings, StepPlanner } from '../../../src/playback/player.types';
import type { PlaybackOptions } from '../../support/playback.types';
import { asScheduled, playbackOf, playPlan, playWholeHistory } from '../../support/playback.utils';

/**
 * A player of the tiny network whose camera takes as long to get to every change, each change it is
 * asked to plan noted in turn.
 *
 * @param leadIn - How long the camera's move to each change takes, seconds at 1×.
 * @returns The facts, the player and the changes planned, by index.
 */
const plannedBy = (leadIn: number) => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: Date.UTC(2026, 0, 1) });
  const planned: number[] = [];
  const planner: StepPlanner = step => {
    planned.push(step.index);
    return leadIn;
  };
  return { facts, planned, player: new Player(facts, () => ({ speed: 1, viewMode: '2d' }), planner) };
};

describe('Player', () => {
  test('is where its time says, however it was ticked there: frame by frame, at any rate, or at once', () => {
    const placeAfter = (frame: number, seconds: number) => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.seek(facts.playheads.on(facts.range.start));
      player.play();
      for (let ticks = Math.round(seconds / frame); ticks > 0; ticks--) player.tick(frame);
      return { cursor: player.cursor, phase: player.phase, progress: player.progress, holdProgress: player.holdProgress, clock: player.clock };
    };
    // Between two changes, in one's lead-in, one held, and between two again further on.
    for (const seconds of [6, 21, 30, 44]) {
      const [smooth, ...others] = [1 / 60, 1 / 20, 1 / 6, seconds].map(frame => placeAfter(frame, seconds));
      for (const other of others) {
        expect([other.cursor, other.phase]).toEqual([smooth!.cursor, smooth!.phase]);
        expect(other.progress).toBeCloseTo(smooth!.progress, 6);
        expect(other.holdProgress).toBeCloseTo(smooth!.holdProgress, 6);
        expect(Math.abs(other.clock - smooth!.clock)).toBeLessThanOrEqual(1);
      }
    }
  });

  test("plays a plan's changes back to back: the next starts in the tick the one before ends, none of it lost", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const [first, second] = facts.changes().filter(change => change.time === null);
    player.seek({ cursor: first!.index, time: player.end, progress: 1 });
    player.play();
    const { holdSeconds } = player.active!.animation.timing;
    expect(player.tick(holdSeconds + 0.1)).toBe(false);
    expect(player.active?.change).toEqual(second);
    expect(player.active?.elapsed).toBeCloseTo(0.1);
  });

  test('stops on each change and plays it through its phases, in order, to the end, which it says it got to', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1899-06-01')));
    player.play();
    const phases = new Map<number, Set<string>>();
    const ended: boolean[] = [];
    for (let frame = 0; frame < 20_000 && player.playing; frame++) {
      ended.push(player.tick(1 / 30));
      const { active, phase } = player;
      if (active && phase) phases.set(active.change.index, (phases.get(active.change.index) ?? new Set()).add(phase));
    }
    expect([...phases.keys()]).toEqual(facts.changes().map(change => change.index));
    for (const seen of phases.values()) expect(seen).toEqual(new Set(['pre', 'draw', 'hold']));
    expect([ended.filter(Boolean), ended.at(-1)]).toEqual([[true], true]);
    expect(player.cursor).toBe(facts.changes().length);
  });

  test("opens at today; plays a plan's steps after every dated one, the clock standing at the end", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    expect(player.clock).toBe(player.today);
    expect(player.cursor).toBe(datedCountOf(facts));
    expect(player.inPlan).toBe(false);
    player.play();
    const started: (number | null)[] = [];
    const inPlanWhileDrawing: boolean[] = [];
    for (let frame = 0; frame < 2000 && player.playing; frame++) {
      const before = player.active?.change;
      player.tick(1 / 30);
      const { active } = player;
      if (active && active.change !== before) started.push(active.change.time);
      if (active) inPlanWhileDrawing.push(player.inPlan);
      expect(player.clock).toBe(player.end);
    }
    expect(started).toEqual([null, null]);
    expect(inPlanWhileDrawing).not.toContain(false);
    expect(player.cursor).toBe(facts.changes().length);
  });

  test("plays a change only inside its step, its camera's beat too: none at its very start, nothing of it played, nor where the one before it on its date ends; none while the clock runs, nor once all has played", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const changes = facts.changes();
    const [first, second] = changes.filter(change => change.time === null);
    const playing = () => player.active?.change ?? null;
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect(playing()).toBeNull();
    player.seek(facts.playheads.before(1));
    expect(playing()).toBeNull();
    player.play();
    player.tick(0.5);
    expect([player.phase, playing()]).toEqual(['pre', changes[1]]);
    // Done, the clock off to the next date: none.
    player.skip();
    expect(playing()).toBeNull();
    // A plan's changes play back to back: where the first ends, the second starts, nothing of it played.
    player.seek(facts.playheads.after(first!.index, 0.5));
    expect(playing()).toEqual(first);
    player.skip();
    expect([player.cursor, playing()]).toEqual([second!.index, null]);
    player.tick(0.1);
    expect(playing()).toEqual(second);
    player.seek(facts.playheads.end());
    expect(playing()).toBeNull();
  });

  test('tells where it is as a playhead: the changes done, the clock, and how far the next one has been drawn', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect(player.playhead).toEqual({ cursor: 1, time: toTimestamp('1905-01-01'), progress: 0 });
    player.skip();
    expect(player.playhead).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: 0 });
    player.play();
    player.tick(player.active!.animation.timing.drawSeconds / 2);
    expect(player.playhead).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: expect.closeTo(0.5) });
  });

  test('names the stations with the change playing made once it is on the map: not while the camera gets there', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect(player.shownAt).toEqual({ cursor: 1, time: toTimestamp('1905-01-01') });
    player.seek(facts.playheads.before(1));
    expect([player.phase, player.drawing, player.shownAt]).toEqual([null, false, { cursor: 1, time: toTimestamp('1910-01-01') }]);
    player.play();
    player.tick(0.5);
    expect([player.phase, player.drawing, player.shownAt]).toEqual(['pre', false, { cursor: 1, time: toTimestamp('1910-01-01') }]);
    player.tick(0.6);
    expect([player.phase, player.drawing, player.shownAt]).toEqual(['draw', true, { cursor: 2, time: toTimestamp('1910-01-01') }]);
  });

  test("seeks a change drawn in part, past the camera's beat, and plays it on from there", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.after(1, 0.25));
    expect([player.phase, player.cursor]).toEqual(['draw', 1]);
    expect(player.playhead).toEqual({ ...facts.playheads.after(1, 0.25), progress: expect.closeTo(0.25) });
    player.play();
    expect(player.tick(player.active!.animation.timing.drawSeconds)).toBe(false);
    expect(player.phase).toBe('hold');
    // Past the last change there is nothing to draw.
    player.seek({ ...facts.playheads.end(), progress: 0.5 });
    expect(player.active).toBeNull();
  });

  test("holds the clock to the change's years: from the last done's date to the next one's, history's start before any", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    const [first, second] = facts.changes();
    player.seek({ cursor: 1, time: toTimestamp('1850-01-01'), progress: 0 });
    expect(player.clock).toBe(first!.time);
    player.seek({ cursor: 1, time: toTimestamp('1990-01-01'), progress: 0 });
    expect([player.cursor, player.clock]).toEqual([1, second!.time]);
    player.seek({ cursor: 0, time: toTimestamp('1990-01-01'), progress: 0 });
    expect([player.cursor, player.clock]).toEqual([0, first!.time]);
    player.seek({ cursor: -2, time: toTimestamp('1800-01-01'), progress: 0 });
    expect([player.cursor, player.clock]).toEqual([0, facts.range.start]);
    expect(facts.playheads.after(0).time).toBe(facts.range.start);
  });

  test('plays each change at the pace of the view the props say, at the speed they say, and again as the view changes', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()));
    const props: PlayerSettings = { speed: 2, viewMode: '3d' };
    const player = new Player(facts, () => props, asScheduled);
    expect(player.speed).toBe(2);
    player.play(facts.playheads.start());
    while (!player.active) player.tick(0.05);
    const { animation } = player.active;
    const change = facts.changeOnMap(player.active.change.index);
    expect(animation.change).toEqual(change);
    expect(animation.timing).toEqual(stepTimingOf(change, '3d'));
    props.viewMode = '2d';
    player.rebuild();
    expect(player.active.animation.timing).toEqual(stepTimingOf(change, '2d'));
  });

  test('builds the change playing again as the map is now seen, as far through each phase as it was', () => {
    const { facts } = playbackOf(asCity(tinyNetwork()));
    const settings: PlayerSettings = { speed: 1, viewMode: '2d' };
    const player = new Player(facts, () => settings, asScheduled);
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    player.skip();
    player.play();
    player.tick(player.active!.animation.timing.drawSeconds * 0.4);
    const flat = player.active!.animation.timing.drawSeconds;
    settings.viewMode = '3d';
    player.rebuild();
    // Drawn slower in 3D, from as far as it had got.
    expect(player.active!.animation.timing.drawSeconds).toBeGreaterThan(flat);
    expect([player.phase, player.progress]).toEqual(['draw', expect.closeTo(0.4)]);
    expect(player.playhead).toMatchObject({ cursor: 1, progress: expect.closeTo(0.4) });
    // Held, it is held as far through.
    const { drawSeconds, holdSeconds } = player.active!.animation.timing;
    player.tick(drawSeconds * 0.6 + holdSeconds / 2);
    settings.viewMode = '2d';
    player.rebuild();
    expect([player.phase, player.holdProgress]).toEqual(['hold', expect.closeTo(0.5)]);
  });

  test('jumps to the end, the plan built', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    player.seek(facts.playheads.end());
    expect(player.cursor).toBe(facts.changes().length);
    expect(player.inPlan).toBe(true);
    player.seek(facts.playheads.on(toTimestamp('1950-01-01')));
    expect(player.inPlan).toBe(false);
  });

  test("skips on to the next change as it starts to draw, started, the camera's beat gone by; from inside it, to its end", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    const [first, second] = facts.changes();
    // From the clock's run: the next change on its date, named as it starts, nothing of it drawn.
    player.seek(facts.playheads.on(toTimestamp('1899-06-01')));
    expect(player.skip()).toBe(false);
    expect([player.cursor, player.clock, player.active?.change, player.phase, player.progress]).toEqual([0, first!.time, first, 'draw', 0]);
    player.skip();
    expect([player.cursor, player.active]).toEqual([1, null]);
    // From a change's date before it starts, the same.
    player.seek(facts.playheads.before(1));
    player.skip();
    expect([player.active?.change, player.phase, player.progress]).toEqual([second, 'draw', 0]);
    // From the camera's beat, to its end, playing on.
    player.seek(facts.playheads.before(1));
    player.play();
    player.tick(0.5);
    expect(player.phase).toBe('pre');
    expect(player.skip()).toBe(false);
    expect([player.cursor, player.active, player.playing]).toEqual([2, null, true]);
  });

  test("waits, before a change draws, as long as its camera's move planned again on the way, from the change's start", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    const later = facts.changes()[2]!;
    player.seek(facts.playheads.before(1));
    player.play();
    player.tick(0.25);
    // Told a quarter of a second in that the move, planned again, gets there 2.25 s after the change's start.
    player.retimeLeadIn(2.25);
    expect(player.active?.preSeconds).toBe(2.25);
    player.tick(1.9);
    expect(player.phase).toBe('pre');
    player.tick(0.2);
    expect([player.phase, player.progress]).toEqual(['draw', expect.closeTo(0.1 / player.active!.animation.timing.drawSeconds, 9)]);
    // Every change after it plays as much later: the next starts 1.25 s later than it would have.
    const { player: scheduled } = playbackOf(asCity(tinyNetwork()));
    for (const each of [player, scheduled]) each.seek(facts.playheads.before(later.index));
    expect(player.seconds - scheduled.seconds).toBeCloseTo(2.25 - CAMERA_PRE_SECONDS, 9);
  });

  test("plans each change's camera as the play gets to its start, once and in turn, and draws it as the move planned ends", () => {
    const { facts, player, planned } = plannedBy(2);
    player.seek(facts.playheads.before(1));
    player.play();
    expect(planned).toEqual([]);
    player.tick(1.9);
    expect([planned, player.phase, player.active?.preSeconds]).toEqual([[1], 'pre', 2]);
    player.tick(0.2);
    expect([planned, player.phase]).toEqual([[1], 'draw']);
    // On to the next change: planned as the play gets to it, the one before not again.
    for (let frame = 0; frame < 3000 && player.active?.change.index !== 2; frame++) player.tick(1 / 30);
    expect([planned, player.phase]).toEqual([[1, 2], 'pre']);
  });

  test('plans every change one tick goes past, in turn, the play as much longer as their moves take', () => {
    const playedWith = (leadIn: number) => {
      const { facts, player, planned } = plannedBy(leadIn);
      player.play(facts.playheads.start());
      const from = player.seconds;
      expect(player.tick(Infinity)).toBe(true);
      return { planned, seconds: player.seconds - from };
    };
    const { facts } = plannedBy(0);
    const indexes = facts.changes().map(change => change.index);
    const [scheduled, slower] = [playedWith(CAMERA_PRE_SECONDS), playedWith(3)];
    expect([scheduled.planned, slower.planned]).toEqual([indexes, indexes]);
    expect(slower.seconds - scheduled.seconds).toBeCloseTo((3 - CAMERA_PRE_SECONDS) * indexes.length, 6);
  });

  test("skips to where the next change starts to draw: where the camera's move, planned as the skip gets to it, ends", () => {
    const { facts, player, planned } = plannedBy(2.5);
    player.seek(facts.playheads.on(toTimestamp('1899-06-01')));
    player.skip();
    expect([planned, player.phase, player.progress]).toEqual([[0], 'draw', 0]);
    expect(player.seconds - player.step!.start).toBeCloseTo(2.5, 9);
  });

  test('plans none of a change sought into, past its start, and the next as the play gets to it', () => {
    const { facts, player, planned } = plannedBy(2);
    player.seek(facts.playheads.after(1, 0.25));
    player.play();
    player.tick(0.1);
    expect([planned, player.phase]).toEqual([[], 'draw']);
    for (let frame = 0; frame < 3000 && player.active?.change.index !== 2; frame++) player.tick(1 / 30);
    expect(planned).toEqual([2]);
  });

  test('jumps to just before a step, so playing starts it, or just past it, on its date', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const dated = facts.changes()[2]!;
    player.seek(facts.playheads.after(3));
    expect(player.cursor).toBe(3);
    expect(player.clock).toBe(dated.time);
    player.seek(facts.playheads.before(2));
    expect(player.cursor).toBe(2);
    player.play();
    player.tick(1 / 30);
    expect(player.active?.change).toEqual(dated);
    // A planned step stands at the end, in the plan.
    player.seek(facts.playheads.after(datedCountOf(facts) + 1));
    expect(player.clock).toBe(player.end);
    expect(player.inPlan).toBe(true);
  });

  test('runs the clock fast through quiet years and slows steadily into the next change, never with a jolt', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    // Five years before red reaches C, D in 1910.
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    player.play();
    const frame = 1 / 60;
    const speeds: number[] = [];
    for (let tick = 0; tick < 1000; tick++) {
      const before = player.clock;
      player.tick(frame);
      if (player.active) break;
      speeds.push((player.clock - before) / YEAR_MS / frame);
    }
    expect(player.active?.change).toEqual(facts.changes()[1]);
    expect(speeds[0]).toBeCloseTo(FAST_YEARS_PER_SECOND);
    expect(speeds.at(-1)).toBeCloseTo(SLOW_YEARS_PER_SECOND);
    // Frame to frame, the speed changes by a few per cent at most.
    // Within bounds: the speed one frame before.
    const changes = speeds.slice(1).map((speed, position) => Math.abs(speed - speeds[position]!) / speed);
    expect(Math.max(...changes)).toBeLessThan(0.05);
  });

  test('plays a step through its phases at their exact edges: a beat for the camera, the change drawn, then held', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    // Red's 1910 stretch: 1 s for the camera, then drawn (its 2 km, and a stop at D), then held 1.2 s.
    player.seek(facts.playheads.before(1));
    expect([player.phase, player.progress, player.holdProgress, player.cursor]).toEqual([null, 0, 0, 1]);
    player.play();
    // Each phase played whole ends just as the next starts.
    player.tick(CAMERA_PRE_SECONDS);
    expect([player.phase, player.progress, player.holdProgress]).toEqual(['draw', 0, 0]);
    const { drawSeconds, holdSeconds } = player.active!.animation.timing;
    player.tick(drawSeconds);
    expect([player.phase, player.progress, player.holdProgress]).toEqual(['hold', 1, 0]);
    player.tick(holdSeconds);
    expect([player.phase, player.progress, player.holdProgress, player.cursor]).toEqual([null, 0, 0, 2]);
    // Half-way through each: the camera's beat, then drawn and held, linearly (each kind of step eases it as it draws).
    player.seek(facts.playheads.before(1));
    player.tick(CAMERA_PRE_SECONDS / 2);
    expect([player.phase, player.progress, player.holdProgress]).toEqual(['pre', 0, 0]);
    player.tick(CAMERA_PRE_SECONDS / 2 + drawSeconds / 2);
    expect([player.phase, player.progress, player.holdProgress]).toEqual(['draw', expect.closeTo(0.5), 0]);
    player.tick(drawSeconds / 2 + holdSeconds / 2);
    expect([player.phase, player.progress, player.holdProgress]).toEqual(['hold', 1, expect.closeTo(0.5)]);
  });

  test('plays faster at a higher speed, read as it runs, and not at all while paused', () => {
    const { facts } = playbackOf(asCity(tinyNetwork()));
    const settings: PlayerSettings = { speed: 1, viewMode: '2d' };
    const playerAt = (date: string) => {
      const player = new Player(facts, () => settings, asScheduled);
      player.seek(facts.playheads.on(toTimestamp(date)));
      return player;
    };
    const player = playerAt('1905-01-01');
    player.seek(facts.playheads.before(1));
    // Paused, it stands on the change's date.
    expect(player.tick(5)).toBe(false);
    expect([player.clock, player.active]).toEqual([toTimestamp('1910-01-01'), null]);
    player.play();
    settings.speed = 2;
    expect(player.speed).toBe(2);
    player.tick(0.25);
    expect(player.active?.elapsed).toBeCloseTo(0.5);
    // Between steps, the clock runs twice as fast too: nine quiet years before green opens in 1970, it runs at its fastest.
    const between = playerAt('1961-01-01');
    between.play();
    const before = between.clock;
    between.tick(0.01);
    expect((between.clock - before) / YEAR_MS).toBeCloseTo(2 * FAST_YEARS_PER_SECOND * 0.01);
  });

  test('ends at today, or at a change dated after it, with the clock there', () => {
    const later = tinyNetwork();
    later.segments[2]!.lines[lineId('green')]!.open = '2030-01-01';
    const { facts, player } = playbackOf(asCity(later));
    expect(player.end).toBe(toTimestamp('2030-01-01'));
    expect(playbackOf(asCity(tinyNetwork())).player.end).toBe(player.today);
    expect(facts.changes().at(-1)?.time).toBe(player.end);
    // From past the last change, the clock runs on to the end before playback stops.
    const fresh = playbackOf(asCity(tinyNetwork()));
    fresh.player.seek(fresh.facts.playheads.after(fresh.facts.changes().length));
    fresh.player.play();
    const ended: boolean[] = [];
    const ticked: { clock: number; playing: boolean }[] = [];
    let frames = 0;
    for (; frames < 5000 && fresh.player.playing; frames++) {
      ended.push(fresh.player.tick(1 / 30));
      ticked.push({ clock: fresh.player.clock, playing: fresh.player.playing });
    }
    // It says it got to the end once, as it does.
    expect([ended.filter(Boolean), ended.at(-1)]).toEqual([[true], true]);
    // Short of the end while it plays on.
    expect(ticked.filter(({ playing }) => playing).map(({ clock }) => clock < fresh.player.end)).not.toContain(false);
    // 36 years from 1990, at 4 a second at most: seconds of frames, not one.
    expect(frames).toBeGreaterThan(200);
    expect(fresh.player.clock).toBe(fresh.player.end);
  });

  test('skips nothing past the last step, and seeks to the first or last step for a place outside them', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.end());
    expect([player.skip(), player.cursor]).toEqual([false, facts.changes().length]);
    player.seek(facts.playheads.before(999));
    expect(player.cursor).toBe(facts.changes().length - 1);
    player.seek(facts.playheads.before(-5));
    expect(player.cursor).toBe(0);
  });

  describe('commands', () => {
    test('starts again at the end: history from its first date, a network with a plan from today, where it starts', () => {
      const history = playbackOf(asCity(tinyNetwork()));
      history.player.seek(history.facts.playheads.end());
      history.player.play();
      expect([history.player.clock, history.player.playing]).toEqual([toTimestamp('1899-01-01'), true]);
      const plan = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
      plan.player.seek(plan.facts.playheads.end());
      plan.player.play();
      expect([plan.player.clock, plan.player.cursor]).toEqual([plan.player.today, datedCountOf(plan.facts)]);
      const planOnly = playbackOf(asCity(planOnlyNetwork()), { plan: planId('first') });
      planOnly.player.seek(planOnly.facts.playheads.end());
      planOnly.player.play();
      expect([planOnly.player.clock, planOnly.player.cursor]).toEqual([planOnly.player.today, 0]);
    });

    test('plays on from here, but from the start again once at the end', () => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.seek(facts.playheads.on(toTimestamp('1935-01-01')));
      player.play();
      expect(player.clock).toBe(toTimestamp('1935-01-01'));
      player.seek(facts.playheads.end());
      player.play();
      expect(player.clock).toBe(facts.range.start);
    });

    test('plays from just before a change, so it plays again', () => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.play(facts.playheads.before(3));
      expect([player.cursor, player.playing]).toEqual([3, true]);
    });

    test('keeps playing or paused as it seeks; at the end, where all has played, playing ends on the next frame', () => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.play();
      player.seek(facts.playheads.on(toTimestamp('1935-01-01')));
      expect(player.playing).toBe(true);
      player.seek(facts.playheads.after(3));
      expect([player.cursor, player.playing]).toEqual([3, true]);
      player.seek(facts.playheads.end());
      expect([player.cursor, player.playing]).toEqual([facts.changes().length, true]);
      expect(player.tick(1 / 30)).toBe(true);
      player.seek(facts.playheads.today());
      expect([player.clock, player.playing]).toEqual([player.today, false]);
    });

    test('steps a year at a time, within the history', () => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.seek(facts.playheads.on(toTimestamp('1935-06-01')));
      player.stepYear(-1);
      expect(player.clock).toBe(toTimestamp('1935-06-01') - YEAR_MS);
      player.seek(facts.playheads.on(facts.range.start));
      player.stepYear(-1);
      expect(player.clock).toBe(facts.range.start);
      player.seek(facts.playheads.today());
      player.stepYear(1);
      expect(player.clock).toBe(player.end);
    });

    test('goes back to the change before the one playing, or the one before the last played', () => {
      const { facts, player } = playbackOf(asCity(tinyNetwork()));
      player.seek(facts.playheads.after(5));
      player.previousChange();
      expect(player.cursor).toBe(3);
      player.play(facts.playheads.before(4));
      player.tick(1 / 60);
      expect(player.active?.change.index).toBe(4);
      player.previousChange();
      expect([player.cursor, player.active]).toEqual([3, null]);
    });
  });

  describe('every city', () => {
    /** Every city kept: its network as the parser reads it, the lines it hides at first, and whether it was never built. */
    const CITIES = storedCities().map(stored => {
      const city = readCity(stored);
      const { hidden, planOnly } = NetworkFacts.create(city);
      return { id: stored.id, city, hidden, planOnly };
    });

    /**
     * The ways a city is shown: as the app opens it, and with what it hides at first shown.
     *
     * @param hidden - The lines it hides at first.
     * @returns Each, said as a test's name says it.
     */
    const waysShown = (hidden: readonly string[]): { shown: string; options: PlaybackOptions }[] => [
      { shown: 'as the app opens it', options: {} },
      ...(hidden.length > 0 ? [{ shown: 'with everything shown', options: { hidden: [] } }] : []),
    ];

    /**
     * The lines other lines are drawn as for a while: hidden, those years go with them.
     *
     * @param city - The city.
     * @returns Their ids.
     */
    const drawnAsByOthers = (city: City): string[] => [...new Set(Object.values(city.lines).flatMap(line => line.aliases.map(alias => alias.as)))];

    /** Each city's history, each way it is shown, and with the lines others are drawn as hidden: a network never built has none. */
    const HISTORIES = CITIES.filter(({ planOnly }) => !planOnly).flatMap(({ id, city, hidden }) => {
      const drawnAs = drawnAsByOthers(city);
      const ways = [
        ...waysShown(hidden),
        ...(drawnAs.length > 0 ? [{ shown: 'with the lines others are drawn as hidden', options: { hidden: [...hidden, ...drawnAs] } }] : []),
      ];
      return ways.map(way => ({ id, city, ...way }));
    });

    /** Each plan of each city, each way it is shown. */
    const PLANS = CITIES.flatMap(({ id, city, hidden }) => keysOf(city.plans).flatMap(plan => waysShown(hidden).map(way => ({ id, city, plan, ...way }))));

    test.each(HISTORIES)(
      '$id plays its whole history $shown, every change to its end, drawing every station each brings',
      ({ city, options }) => {
        const played = playWholeHistory(city, options);
        expect(played).toMatchObject({ cursor: played.steps, ended: true, mostHighlighted: played.mostBrought });
        // Every ring and pop-in a change starts is over within its own step.
        expect(played.leastSinceAtEnd).toBeGreaterThanOrEqual(PULSE_SECONDS);
      },
      60_000,
    );

    test.each(PLANS)('$id plays on through its $plan plan $shown, section by section, drawing every station each brings', ({ city, plan, options }) => {
      const played = playPlan(city, { ...options, plan });
      expect(played.steps).toBeGreaterThan(0);
      expect(played).toMatchObject({ cursor: played.steps, ended: true, mostHighlighted: played.mostBrought });
      expect(played.leastSinceAtEnd).toBeGreaterThanOrEqual(PULSE_SECONDS);
    });
  });
});
