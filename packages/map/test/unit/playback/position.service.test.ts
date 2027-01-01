import { NetworkFacts } from '@raillineage/engine/facts.service';
import { datedCountOf } from '@raillineage/engine/testing/facts';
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
import { PlayPosition } from '../../../src/playback/position.service';
import { STEPPING_BASE, UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import type { PlaybackOptions } from '../../support/playback.types';
import { asScheduled, playbackOf, playOn, playPlan, playWholeHistory, seeAs, skipOn, standAt } from '../../support/playback.utils';

describe('PlayPosition', () => {
  test("plays a plan's changes back to back: the next starts where the one before ends, none of it lost", () => {
    const playback = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const { facts, position } = playback;
    const [first, second] = facts.changes().filter(change => change.time === null);
    standAt(playback, { cursor: first!.index, time: facts.range.end, progress: 1 });
    const { holdSeconds } = position.animation!.timing;
    expect(playOn(playback, holdSeconds + 0.1)).toBe(false);
    expect(position.step?.index).toBe(second!.index);
    expect(position.seconds - position.step!.start).toBeCloseTo(0.1);
  });

  test('stops on each change and plays it through its phases, in order, to the end', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.on(toTimestamp('1899-06-01')));
    const phases = new Map<number, Set<string>>();
    const ended: boolean[] = [];
    for (let frame = 0; frame < 20_000 && !ended.at(-1); frame++) {
      ended.push(playOn(playback, 1 / 30));
      const { step, phase } = position;
      if (step && phase) phases.set(step.index, (phases.get(step.index) ?? new Set()).add(phase));
    }
    expect([...phases.keys()]).toEqual(facts.changes().map(change => change.index));
    for (const seen of phases.values()) expect(seen).toEqual(new Set(['pre', 'draw', 'hold']));
    expect([ended.filter(Boolean), ended.at(-1)]).toEqual([[true], true]);
    expect(position.cursor).toBe(facts.changes().length);
  });

  test("opens at today, as given; plays a plan's steps after every dated one, the clock standing at the end", () => {
    const playback = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const { facts, position } = playback;
    expect([position.clock, position.cursor]).toEqual([facts.range.today, datedCountOf(facts)]);
    const started: (number | null)[] = [];
    let ended = false;
    for (let frame = 0; frame < 2000 && !ended; frame++) {
      const before = position.step?.index;
      ended = playOn(playback, 1 / 30);
      const { step } = position;
      if (step && step.index !== before) started.push(facts.changes()[step.index]!.time);
      expect(position.clock).toBe(facts.range.end);
    }
    expect(started).toEqual([null, null]);
    expect(position.cursor).toBe(facts.changes().length);
  });

  test("plays a change only inside its step, its camera's beat too: none at its very start, nothing of it played, nor where the one before it on its date ends; none while the clock runs, nor once all has played", () => {
    const playback = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const { facts, position } = playback;
    const [first, second] = facts.changes().filter(change => change.time === null);
    const playing = () => position.step?.index ?? null;
    standAt(playback, facts.playheads.on(toTimestamp('1905-01-01')));
    expect([playing(), position.animation]).toEqual([null, null]);
    standAt(playback, facts.playheads.before(1));
    expect(playing()).toBeNull();
    playOn(playback, 0.5);
    expect([position.phase, playing()]).toEqual(['pre', 1]);
    // Done, the clock off to the next date: none.
    skipOn(playback);
    expect([playing(), position.animation]).toEqual([null, null]);
    // A plan's changes play back to back: where the first ends, the second starts, nothing of it played.
    standAt(playback, facts.playheads.after(first!.index, 0.5));
    expect(playing()).toBe(first!.index);
    skipOn(playback);
    expect([position.cursor, playing()]).toEqual([second!.index, null]);
    playOn(playback, 0.1);
    expect(playing()).toBe(second!.index);
    standAt(playback, facts.playheads.end());
    expect(playing()).toBeNull();
  });

  test('tells where it is as a playhead: the changes done, the clock, and how far the next one has been drawn', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.on(toTimestamp('1905-01-01')));
    expect(position.playhead).toEqual({ cursor: 1, time: toTimestamp('1905-01-01'), progress: 0 });
    standAt(playback, facts.playheads.before(1));
    expect(position.playhead).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: 0 });
    playOn(playback, CAMERA_PRE_SECONDS + position.schedule.timing(1).drawSeconds / 2);
    expect(position.playhead).toEqual({ cursor: 1, time: toTimestamp('1910-01-01'), progress: expect.closeTo(0.5) });
  });

  test('names the stations with the change playing made once it is on the map: not while the camera gets there, and still as it holds', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.on(toTimestamp('1905-01-01')));
    expect(position.shownAt).toEqual({ cursor: 1, time: toTimestamp('1905-01-01') });
    standAt(playback, facts.playheads.before(1));
    expect([position.phase, position.drawing, position.shownAt]).toEqual([null, false, { cursor: 1, time: toTimestamp('1910-01-01') }]);
    playOn(playback, 0.5);
    expect([position.phase, position.drawing, position.shownAt]).toEqual(['pre', false, { cursor: 1, time: toTimestamp('1910-01-01') }]);
    playOn(playback, 0.6);
    expect([position.phase, position.drawing, position.shownAt]).toEqual(['draw', true, { cursor: 2, time: toTimestamp('1910-01-01') }]);
    playOn(playback, position.animation!.timing.drawSeconds);
    expect([position.phase, position.drawing, position.shownAt]).toEqual(['hold', true, { cursor: 2, time: toTimestamp('1910-01-01') }]);
  });

  test('asks of the network under it what the change playing does, at the phase it is in; between changes, nothing', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.after(1, 0.25));
    expect(position.base).toBe(STEPPING_BASE);
    // A suspension leaves its stretch whole while the camera gets there, and has its say over it as it draws.
    standAt(playback, facts.playheads.before(5));
    playOn(playback, 0.5);
    expect([position.phase, position.base]).toEqual(['pre', UNTOUCHED_BASE]);
    standAt(playback, facts.playheads.after(5, 0.5));
    expect([position.phase, position.base]).toEqual(['draw', STEPPING_BASE]);
    standAt(playback, facts.playheads.after(2));
    expect([position.step, position.base]).toEqual([null, UNTOUCHED_BASE]);
  });

  test('stands where it is made at, at once: a change drawn in part, with its animation, before any time is given again', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: Date.UTC(2026, 0, 1) });
    const position = new PlayPosition(facts, asScheduled, { time: facts.playheads.after(1, 0.25), viewMode: '2d' }, null);
    expect([position.phase, position.cursor, position.animation?.change]).toEqual(['draw', 1, facts.changeOnMap(1)]);
  });

  test("stands in a change drawn in part, past the camera's beat, and plays it on from there", () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.after(1, 0.25));
    expect([position.phase, position.cursor]).toEqual(['draw', 1]);
    expect(position.playhead).toEqual({ ...facts.playheads.after(1, 0.25), progress: expect.closeTo(0.25) });
    expect(playOn(playback, position.animation!.timing.drawSeconds)).toBe(false);
    expect(position.phase).toBe('hold');
    // Past the last change there is nothing to draw.
    standAt(playback, { ...facts.playheads.end(), progress: 0.5 });
    expect([position.step, position.animation]).toEqual([null, null]);
  });

  test("holds the clock to the change's years: from the last done's date to the next one's, history's start before any", () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    const [first, second] = facts.changes();
    standAt(playback, { cursor: 1, time: toTimestamp('1850-01-01'), progress: 0 });
    expect(position.clock).toBe(first!.time);
    standAt(playback, { cursor: 1, time: toTimestamp('1990-01-01'), progress: 0 });
    expect([position.cursor, position.clock]).toEqual([1, second!.time]);
    standAt(playback, { cursor: 0, time: toTimestamp('1990-01-01'), progress: 0 });
    expect([position.cursor, position.clock]).toEqual([0, first!.time]);
    standAt(playback, { cursor: -2, time: toTimestamp('1800-01-01'), progress: 0 });
    expect([position.cursor, position.clock]).toEqual([0, facts.range.start]);
    expect(facts.playheads.after(0).time).toBe(facts.range.start);
  });

  test("plays each change at the pace of the view the props say, its animation made again as the view changes and kept while it doesn't", () => {
    const playback = playbackOf(asCity(tinyNetwork()), { view: '3d' });
    const { facts, position } = playback;
    standAt(playback, facts.playheads.after(1, 0.4));
    const { animation } = position;
    const change = facts.changeOnMap(1);
    expect([animation?.change, animation?.timing]).toEqual([change, stepTimingOf(change, '3d')]);
    playOn(playback, 0.1);
    expect(position.animation).toBe(animation);
    seeAs(playback, '2d');
    expect([position.schedule.view, position.animation?.timing]).toEqual(['2d', stepTimingOf(change, '2d')]);
  });

  test('stands as far through each phase seen another way as it was, at the time given there (`Schedule.timeAt`)', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.after(1, 0.4));
    const flat = position.animation!.timing.drawSeconds;
    seeAs(playback, '3d');
    // Drawn slower in 3D, from as far as it had got.
    expect(position.animation!.timing.drawSeconds).toBeGreaterThan(flat);
    expect([position.phase, position.progress]).toEqual(['draw', expect.closeTo(0.4)]);
    expect(position.playhead).toMatchObject({ cursor: 1, progress: expect.closeTo(0.4) });
    // Held, it is held as far through.
    const { drawSeconds, holdSeconds } = position.animation!.timing;
    standAt(playback, position.seconds + drawSeconds * 0.6 + holdSeconds / 2);
    seeAs(playback, '2d');
    expect([position.phase, position.holdProgress]).toEqual(['hold', expect.closeTo(0.5)]);
  });

  test("skips on to the next change as it starts to draw, started, the camera's beat gone by; from inside it, to its end", () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    const [first, second] = facts.changes();
    // From the clock's run: the next change on its date, playing as it starts, nothing of it drawn.
    standAt(playback, facts.playheads.on(toTimestamp('1899-06-01')));
    skipOn(playback);
    expect([position.cursor, position.clock, position.step?.index, position.phase, position.progress]).toEqual([0, first!.time, first!.index, 'draw', 0]);
    skipOn(playback);
    expect([position.cursor, position.step]).toEqual([1, null]);
    // From a change's date before it starts, the same.
    standAt(playback, facts.playheads.before(1));
    skipOn(playback);
    expect([position.step?.index, position.phase, position.progress]).toEqual([second!.index, 'draw', 0]);
    // From the camera's beat, to its end.
    standAt(playback, facts.playheads.before(1));
    playOn(playback, 0.5);
    expect(position.phase).toBe('pre');
    skipOn(playback);
    expect([position.cursor, position.step]).toEqual([2, null]);
  });

  test("waits, before a change draws, as long as its camera's move planned again on the way, from the change's start, standing where it is", () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    const later = facts.changes()[2]!;
    standAt(playback, facts.playheads.before(1));
    playOn(playback, 0.25);
    // Told a quarter of a second in that the move, planned again, gets there 2.25 s after the change's start.
    position.retimeLeadIn(2.25);
    expect([position.step?.leadIn, position.phase, position.seconds - position.step!.start]).toEqual([2.25, 'pre', expect.closeTo(0.25, 9)]);
    playOn(playback, 1.9);
    expect(position.phase).toBe('pre');
    playOn(playback, 0.2);
    expect([position.phase, position.progress]).toEqual(['draw', expect.closeTo(0.1 / position.animation!.timing.drawSeconds, 9)]);
    // Every change after it plays as much later: the next starts 1.25 s later than it would have.
    const scheduled = playbackOf(asCity(tinyNetwork()));
    for (const each of [playback, scheduled]) standAt(each, facts.playheads.before(later.index));
    expect(position.seconds - scheduled.position.seconds).toBeCloseTo(2.25 - CAMERA_PRE_SECONDS, 9);
    // Between changes there is none to wait for.
    position.retimeLeadIn(9);
    expect(position.step).toBeNull();
  });

  test('told a lead-in already past, draws at once, as far through as the time past it', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.before(1));
    playOn(playback, 0.25);
    // The camera got there a tenth of a second after the change's start: it has drawn for 0.15 s by now.
    position.retimeLeadIn(0.1);
    expect([position.phase, position.progress]).toEqual(['draw', expect.closeTo(0.15 / position.animation!.timing.drawSeconds, 9)]);
  });

  test('stands just before a step, so playing starts it, or just past it, on its date', () => {
    const playback = playbackOf(asCity(tinyNetwork()), { plan: planId('extension') });
    const { facts, position } = playback;
    const dated = facts.changes()[2]!;
    standAt(playback, facts.playheads.after(3));
    expect([position.cursor, position.clock]).toEqual([3, dated.time]);
    standAt(playback, facts.playheads.before(2));
    expect(position.cursor).toBe(2);
    playOn(playback, 1 / 30);
    expect(position.step?.index).toBe(dated.index);
    // A planned step stands at the end.
    standAt(playback, facts.playheads.after(datedCountOf(facts) + 1));
    expect(position.clock).toBe(facts.range.end);
  });

  test('runs the clock fast through quiet years and slows steadily into the next change, never with a jolt', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    // Five years before red reaches C, D in 1910.
    standAt(playback, facts.playheads.on(toTimestamp('1905-01-01')));
    const frame = 1 / 60;
    const speeds: number[] = [];
    for (let tick = 0; tick < 1000; tick++) {
      const before = position.clock;
      playOn(playback, frame);
      if (position.step) break;
      speeds.push((position.clock - before) / YEAR_MS / frame);
    }
    expect(position.step?.index).toBe(1);
    expect(speeds[0]).toBeCloseTo(FAST_YEARS_PER_SECOND);
    expect(speeds.at(-1)).toBeCloseTo(SLOW_YEARS_PER_SECOND);
    // Frame to frame, the speed changes by a few per cent at most.
    // Within bounds: the speed one frame before.
    const changes = speeds.slice(1).map((speed, index) => Math.abs(speed - speeds[index]!) / speed);
    expect(Math.max(...changes)).toBeLessThan(0.05);
  });

  test('plays a step through its phases at their exact edges: a beat for the camera, the change drawn, then held', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    // Red's 1910 stretch: 1 s for the camera, then drawn (its 2 km, and a stop at D), then held 1.2 s.
    standAt(playback, facts.playheads.before(1));
    expect([position.phase, position.progress, position.holdProgress, position.cursor]).toEqual([null, 0, 0, 1]);
    // Each phase played whole ends just as the next starts.
    playOn(playback, CAMERA_PRE_SECONDS);
    expect([position.phase, position.progress, position.holdProgress]).toEqual(['draw', 0, 0]);
    const { drawSeconds, holdSeconds } = position.animation!.timing;
    playOn(playback, drawSeconds);
    expect([position.phase, position.progress, position.holdProgress]).toEqual(['hold', 1, 0]);
    playOn(playback, holdSeconds);
    expect([position.phase, position.progress, position.holdProgress, position.cursor]).toEqual([null, 0, 0, 2]);
    // Half-way through each: the camera's beat, then drawn and held, linearly (each kind of step eases it as it draws).
    standAt(playback, facts.playheads.before(1));
    playOn(playback, CAMERA_PRE_SECONDS / 2);
    expect([position.phase, position.progress, position.holdProgress]).toEqual(['pre', 0, 0]);
    playOn(playback, CAMERA_PRE_SECONDS / 2 + drawSeconds / 2);
    expect([position.phase, position.progress, position.holdProgress]).toEqual(['draw', expect.closeTo(0.5), 0]);
    playOn(playback, drawSeconds / 2 + holdSeconds / 2);
    expect([position.phase, position.progress, position.holdProgress]).toEqual(['hold', 1, expect.closeTo(0.5)]);
  });

  test('ends at today, or at a change dated after it, with the clock there, short of it until the clock has run on', () => {
    const later = tinyNetwork();
    later.segments[2]!.lines[lineId('green')]!.open = '2030-01-01';
    const playback = playbackOf(asCity(later));
    const { facts, position } = playback;
    expect(facts.changes().at(-1)?.time).toBe(toTimestamp('2030-01-01'));
    standAt(playback, facts.playheads.end());
    expect(position.clock).toBe(toTimestamp('2030-01-01'));
    // From past the last change, the clock runs on to the end.
    const fresh = playbackOf(asCity(tinyNetwork()));
    standAt(fresh, fresh.facts.playheads.after(fresh.facts.changes().length));
    const ended: boolean[] = [];
    const clocks: number[] = [];
    for (let frames = 0; frames < 5000 && !ended.at(-1); frames++) {
      ended.push(playOn(fresh, 1 / 30));
      clocks.push(fresh.position.clock);
    }
    expect([ended.filter(Boolean), ended.at(-1)]).toEqual([[true], true]);
    // Short of the end until it gets there; 36 years from 1990, at 4 a second at most: seconds of frames, not one.
    expect(clocks.slice(0, -1).map(clock => clock < fresh.facts.range.end)).not.toContain(false);
    expect(clocks.length).toBeGreaterThan(200);
    expect(fresh.position.clock).toBe(fresh.facts.range.end);
  });

  test('skips nothing past the last step, and stands at the first or last step for a place outside them', () => {
    const playback = playbackOf(asCity(tinyNetwork()));
    const { facts, position } = playback;
    standAt(playback, facts.playheads.end());
    expect(position.schedule.skipFrom(position.seconds)).toBeNull();
    standAt(playback, facts.playheads.before(999));
    expect(position.cursor).toBe(facts.changes().length - 1);
    standAt(playback, facts.playheads.before(-5));
    expect(position.cursor).toBe(0);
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
