import { NetworkFacts } from '@raillineage/engine/facts.service';
import { planOnlyNetwork } from '@raillineage/engine/testing/planOnlyNetwork';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { City } from '@raillineage/parser/city.types';
import { readCity, storedCities } from '@raillineage/parser/stored.utils';
import { asCity, lineId, planId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { YEAR_MS, toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { FAST_YEARS_PER_SECOND, SLOW_YEARS_PER_SECOND } from '../../../src/playback/player.constants';
import { Player } from '../../../src/playback/player.service';
import { StepAnimation } from '../../../src/steps/animation.service';
import type { ViewMode } from '../../../src/transitMap.types';
import type { PlaybackOptions } from '../../support/playback.types';
import { playbackOf, playPlan, playWholeHistory } from '../../support/playback.utils';

/**
 * How many of a network's changes have a date: all but a plan's.
 *
 * @param facts - The network.
 * @returns The count.
 */
const datedCount = (facts: NetworkFacts): number => facts.changes().filter(change => change.time !== null).length;

describe('Player', () => {
  test('stops on each step and plays it through its phases to the end', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1899-06-01')));
    player.play();
    const events: string[] = [];
    for (let frame = 0; frame < 20_000 && player.playing; frame++) events.push(...player.tick(1 / 30).map(event => event.type));
    expect(events.filter(type => type === 'stepStart')).toHaveLength(facts.changes().length);
    expect(events.at(-1)).toBe('end');
    expect(player.cursor).toBe(facts.changes().length);
  });

  test("opens at today; plays a plan's steps after every dated one, the clock standing at the end", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    expect(player.clock).toBe(player.today);
    expect(player.cursor).toBe(datedCount(facts));
    expect(player.inPlan).toBe(false);
    player.play();
    const started: boolean[] = [];
    const inPlanWhileDrawing: boolean[] = [];
    for (let frame = 0; frame < 2000 && player.playing; frame++) {
      for (const event of player.tick(1 / 30)) if (event.type === 'stepStart') started.push(event.playback.change.time === null);
      if (player.active) inPlanWhileDrawing.push(player.inPlan);
      expect(player.clock).toBe(player.end);
    }
    expect(started).toEqual([true, true]);
    expect(inPlanWhileDrawing).not.toContain(false);
    expect(player.cursor).toBe(facts.changes().length);
  });

  test('tells where it is as a playhead: the changes done, the clock, and how far the next one has been drawn', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect(player.playhead).toEqual({ cursor: 1, time: toTimestamp('1905-01-01'), progress: 0 });
    player.skip();
    player.play();
    player.tick(1);
    player.tick(player.active!.animation.drawSeconds / 2);
    expect(player.playhead).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: expect.closeTo(0.5) });
  });

  test('names the stations with the change playing made once it is on the map: not while the camera gets there', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect(player.shownAt).toEqual({ cursor: 1, time: toTimestamp('1905-01-01') });
    player.skip();
    expect([player.phase, player.drawing, player.shownAt]).toEqual(['pre', false, { cursor: 1, time: toTimestamp('1910-01-01') }]);
    player.play();
    player.tick(player.active!.preSeconds);
    expect([player.phase, player.drawing, player.shownAt]).toEqual(['draw', true, { cursor: 2, time: toTimestamp('1910-01-01') }]);
  });

  test("seeks a change drawn in part, past the camera's beat, and plays it on from there", () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.after(1, 0.25));
    expect([player.phase, player.cursor]).toEqual(['draw', 1]);
    expect(player.playhead).toEqual({ ...facts.playheads.after(1, 0.25), progress: expect.closeTo(0.25) });
    player.play();
    expect(player.tick(player.active!.animation.drawSeconds).map(event => event.type)).toEqual([]);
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

  test('builds the change playing again as the map is now seen, as far through each phase as it was', () => {
    const facts = playbackOf(asCity(tinyNetwork())).facts;
    let view: ViewMode = '2d';
    const player = new Player(
      facts,
      change => new StepAnimation(facts.changeOnMap(change.index), { geometry: facts, view }),
      () => ({ speed: 1 }),
    );
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    player.skip();
    player.play();
    player.tick(1);
    player.tick(player.active!.animation.drawSeconds * 0.4);
    const flat = player.active!.animation.drawSeconds;
    view = '3d';
    player.rebuild();
    // Drawn slower in 3D, from as far as it had got.
    expect(player.active!.animation.drawSeconds).toBeGreaterThan(flat);
    expect([player.phase, player.progress]).toEqual(['draw', expect.closeTo(0.4)]);
    expect(player.playhead).toMatchObject({ cursor: 1, progress: expect.closeTo(0.4) });
    // Held, it is held as far through.
    player.tick(player.active!.animation.drawSeconds * 0.6 + player.active!.animation.holdSeconds / 2);
    view = '2d';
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

  test('skips to the next step, then finishes it', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.on(toTimestamp('1899-06-01')));
    expect(player.skip().map(event => event.type)).toEqual(['stepStart']);
    expect(player.skip().map(event => event.type)).toEqual(['stepEnd']);
    expect(player.cursor).toBe(1);
  });

  test('tells the change after those done: the one playing, or the one it plays next; none once every one has played', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const changes = facts.changes();
    player.seek(facts.playheads.after(1));
    expect(player.next).toEqual(changes[1]);
    player.skip();
    expect([player.active?.change, player.next]).toEqual([changes[1], changes[1]]);
    expect(player.skip()).toEqual([{ type: 'stepEnd', change: changes[1] }]);
    expect(player.next).toEqual(changes[2]);
    // A plan's own, undated, after the rest.
    player.seek(facts.playheads.after(datedCount(facts)));
    expect(player.next?.time).toBeNull();
    player.seek(facts.playheads.end());
    expect(player.next).toBeNull();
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
    expect(player.tick(1 / 30).map(event => event.type)).toEqual(['stepStart']);
    expect(player.active?.change).toEqual(dated);
    // A planned step stands at the end, in the plan.
    player.seek(facts.playheads.after(datedCount(facts) + 1));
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
    player.seek(facts.playheads.on(toTimestamp('1905-01-01')));
    expect([player.phase, player.progress, player.holdProgress]).toEqual([null, 0, 0]);
    player.skip();
    player.play();
    expect(player.phase).toBe('pre');
    expect(player.progress).toBeCloseTo(0);
    expect(player.holdProgress).toBe(0);
    player.tick(0.5);
    expect(player.phase).toBe('pre');
    player.tick(0.5);
    expect(player.phase).toBe('draw');
    expect(player.progress).toBeCloseTo(0);
    const drawSeconds = player.active!.animation.drawSeconds;
    player.tick(drawSeconds / 2);
    // Linear: each kind of step eases it as it draws.
    expect(player.progress).toBeCloseTo(0.5);
    player.tick(drawSeconds / 2);
    expect([player.phase, player.progress]).toEqual(['hold', 1]);
    expect(player.holdProgress).toBeCloseTo(0, 6);
    player.tick(0.6);
    expect(player.holdProgress).toBeCloseTo(0.5);
    expect(player.tick(0.6).map(event => event.type)).toEqual(['stepEnd']);
    expect([player.phase, player.progress, player.holdProgress, player.cursor]).toEqual([null, 0, 0, 2]);
  });

  test('plays faster at a higher speed, read as it runs, and not at all while paused', () => {
    const { facts } = playbackOf(asCity(tinyNetwork()));
    const settings = { speed: 1 };
    const playerAt = (date: string) => {
      const player = new Player(
        facts,
        change => new StepAnimation(facts.changeOnMap(change.index), { geometry: facts, view: '2d' }),
        () => settings,
      );
      player.seek(facts.playheads.on(toTimestamp(date)));
      return player;
    };
    const player = playerAt('1905-01-01');
    player.skip();
    expect(player.tick(5)).toEqual([]);
    expect(player.active?.elapsed).toBe(0);
    player.play();
    settings.speed = 2;
    expect(player.speed).toBe(2);
    player.tick(0.25);
    expect(player.active?.elapsed).toBe(0.5);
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
    const events: string[] = [];
    const ticked: { clock: number; playing: boolean }[] = [];
    let frames = 0;
    for (; frames < 5000 && fresh.player.playing; frames++) {
      events.push(...fresh.player.tick(1 / 30).map(event => event.type));
      ticked.push({ clock: fresh.player.clock, playing: fresh.player.playing });
    }
    expect(events).toEqual(['end']);
    // Short of the end while it plays on.
    expect(ticked.filter(({ playing }) => playing).map(({ clock }) => clock < fresh.player.end)).not.toContain(false);
    // 36 years from 1990, at 4 a second at most: seconds of frames, not one.
    expect(frames).toBeGreaterThan(200);
    expect(fresh.player.clock).toBe(fresh.player.end);
  });

  test('skips nothing past the last step, and seeks to the first or last step for a place outside them', () => {
    const { facts, player } = playbackOf(asCity(tinyNetwork()));
    player.seek(facts.playheads.end());
    expect(player.skip()).toEqual([]);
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
      expect([plan.player.clock, plan.player.cursor]).toEqual([plan.player.today, datedCount(plan.facts)]);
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
      expect(player.tick(1 / 30).map(event => event.type)).toEqual(['end']);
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
      player.skip();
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
        expect(played).toMatchObject({ started: played.steps, cursor: played.steps, ended: true, mostHighlighted: played.mostBrought });
      },
      60_000,
    );

    test.each(PLANS)('$id plays on through its $plan plan $shown, section by section, drawing every station each brings', ({ city, plan, options }) => {
      const played = playPlan(city, { ...options, plan });
      expect(played.steps).toBeGreaterThan(0);
      expect(played).toMatchObject({ started: played.steps, cursor: played.steps, ended: true, mostHighlighted: played.mostBrought });
    });
  });
});
