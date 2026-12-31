import type { ChangeOnMap } from '@raillineage/engine/changeOnMap.types';
import type { ChangeInfo, StationChange } from '@raillineage/engine/facts.types';
import { awayWithNoReturn, tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { StationId } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test } from 'vitest';
import { POP_IN_SECONDS, PULSE_SECONDS } from '../../../src/layers/ids.constants';
import { arrivalsOf, frontKmAt, frontSecondsAt, growthSeconds } from '../../../src/planning/growth.utils';
import { CHANGE_PLAYS, GROWTH_PACE } from '../../../src/planning/schedule.constants';
import { stepTimingOf } from '../../../src/planning/schedule.utils';
import { STEPPING_BASE, UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { StepAnimation } from '../../../src/steps/animation.service';
import { emptyDrawing, sameBase } from '../../../src/steps/animation.utils';
import type { ViewMode } from '../../../src/transitMap.types';
import { playbackOf, renderStateOf, snapshotIn, standAt } from '../../support/playback.utils';
import { ONE_KM } from '../../support/stepFrames.constants';
import { stepAfter, stretchIn, withBranch } from '../../support/stepFrames.utils';

/**
 * Every change of the tiny network, B closed for a spell on red too, a station's suspension and its
 * return as well as the network's own, and its plan's: each as the map plays it in a view, on the
 * network under it.
 *
 * @param view - How the map is seen.
 * @returns Each change's animation, and the render state and snapshot it is drawn on.
 */
const everyKind = (view: ViewMode) => {
  const network = tinyNetwork();
  network.stations[stationId('b')] = {
    ...network.stations[stationId('b')]!,
    suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
  };
  const playback = playbackOf(asCity(network), { plan: planId('extension'), view });
  return playback.facts.changes().map(change => {
    standAt(playback, playback.facts.playheads.before(change.index));
    const onMap = playback.facts.changeOnMap(change.index);
    const animation = new StepAnimation(onMap, stepTimingOf(onMap, view), playback.facts);
    const state = { ...renderStateOf(playback), base: animation.baseAt('draw', 0.5) };
    return { animation, state, snapshot: snapshotIn(playback, state) };
  });
};

/**
 * The tiny network with blue's branch on from E to a station F of its own, D – E – F closing alone in
 * 1951: E and F leave the map, D stays on red.
 *
 * @returns The network.
 */
const closingToF = () => {
  const network = withBranch();
  network.stations[stationId('f')] = { name: 'F', coordinate: [5 * ONE_KM, 51.5] };
  network.segments.push({
    stationA: stationId('f'),
    stationB: stationId('e'),
    lines: { [lineId('blue')]: { open: '1930-01-01', close: '1951-01-01' } },
    coordinates: [
      [5 * ONE_KM, 51.5],
      [4 * ONE_KM, 51.5],
    ],
  });
  network.segments.at(-2)!.lines[lineId('blue')]!.close = '1951-01-01';
  return network;
};

describe('StepAnimation', () => {
  describe('every kind', () => {
    test('draws every kind of step from start to end', () => {
      const kinds = new Set<string>();
      for (const { animation, state, snapshot } of everyKind('2d')) {
        kinds.add(animation.change.kind);
        for (const [progress, holdProgress] of [
          [0, 0],
          [0.5, 0],
          [1, 0],
          [1, 0.5],
          [1, 1],
        ] as const) {
          const drawing = emptyDrawing();
          animation.draw({ state, snapshot, progress, holdProgress }, drawing);
          // Whatever it draws is in some line's colour, and a closing station never fades beyond nothing.
          for (const feature of [...drawing.lines.features, ...drawing.growing.features]) expect(feature.properties.color).toMatch(/^#[0-9a-f]{6}$/);
          for (const opacity of drawing.fading.values()) expect(opacity).toBeGreaterThanOrEqual(0);
        }
      }
      expect(kinds).toEqual(new Set(['open', 'resume', 'close', 'suspend', 'infill', 'stationResume', 'stationClose', 'stationSuspend', 'rename', 'identity']));
    });

    test('rings each station it brings on from when it comes (`arrivalsOf`), in every kind and either view: the cue a video sounds it on', () => {
      const bringing = new Set(['open', 'resume', 'infill', 'stationResume']);
      let rung = 0;
      for (const view of ['2d', '3d'] as const) {
        const changes = everyKind(view).filter(each => bringing.has(each.animation.change.kind));
        for (const { animation, state, snapshot } of changes) {
          const { change, timing } = animation;
          const arrivals = arrivalsOf(change, timing);
          const ringing = (seconds: number) => {
            const drawing = emptyDrawing();
            animation.draw({ state, snapshot, progress: Math.min(1, seconds / timing.drawSeconds), holdProgress: 0 }, drawing);
            return drawing.highlighted.size;
          };
          for (const arrival of arrivals) expect(ringing(arrival)).toBe(arrivals.filter(each => each <= arrival).length);
          expect(ringing(timing.drawSeconds)).toBe(arrivals.length);
          rung += arrivals.length;
        }
      }
      expect(rung).toBeGreaterThan(4);
    });

    test('is done with each station it gets to by the time it ends, in either view: every pop-in and ring over within its own step', () => {
      const ending = (['2d', '3d'] as const).flatMap(view =>
        everyKind(view).flatMap(({ animation, state, snapshot }) => {
          const drawing = emptyDrawing();
          animation.draw({ state, snapshot, progress: 1, holdProgress: 1 }, drawing);
          return [...drawing.since.values()];
        }),
      );
      expect(ending.length).toBeGreaterThan(0);
      expect(Math.min(...ending)).toBeGreaterThanOrEqual(Math.max(POP_IN_SECONDS, PULSE_SECONDS));
    });

    test("draws a plan's stretch as the map draws a plan, dashed, while it grows and once it has; built track it brings back, solid", () => {
      const playback = playbackOf(asCity(awayWithNoReturn()), { plan: planId('extension') });
      const changes = playback.facts.changes();
      const state = renderStateOf(playback);
      const plannedOf = (change: ChangeInfo) => {
        standAt(playback, playback.facts.playheads.before(change.index));
        const drawing = emptyDrawing();
        const onMap = playback.facts.changeOnMap(change.index);
        new StepAnimation(onMap, stepTimingOf(onMap, '2d'), playback.facts).draw(
          { state, snapshot: snapshotIn(playback, state), progress: 0.5, holdProgress: 0 },
          drawing,
        );
        return [...drawing.lines.features, ...drawing.growing.features].map(feature => feature.properties.planned);
      };
      const openings = changes.filter(change => change.kind === 'open');
      // A plan's own have no date.
      expect(openings.filter(change => change.time === null).flatMap(plannedOf)).toContain(true);
      expect(openings.filter(change => change.time === null).flatMap(plannedOf)).not.toContain(false);
      expect(openings.filter(change => change.time !== null).flatMap(plannedOf)).not.toContain(true);
      const back = changes.filter(change => change.kind === 'resume' && change.time === null).flatMap(plannedOf);
      expect(new Set(back)).toEqual(new Set([false]));
    });
  });
});

describe('StepAnimation, opening a stretch', () => {
  /** Red's 1910 stretch: from B, already on the map, on to C and D, 1 km each. */
  const extension = () => stepAfter(tinyNetwork(), '1905-01-01');

  test('times each station a line calls at from when its front gets there, on through the hold; one it has yet to get to, not at all', () => {
    const { animation, draw } = extension();
    const { timing } = animation;
    // B, where it sets off, from the drawing's start; C, which red runs through, not at all.
    expect(draw(0.5).since.get(stationId('b'))).toBeCloseTo(0.5 * timing.drawSeconds, 9);
    expect([draw(0.75).since.has(stationId('c')), draw(0.5).since.has(stationId('d'))]).toEqual([false, false]);
    // D, where the front waits as it ends: as long since as it has waited, then the hold on top.
    expect(draw(1).since.get(stationId('d'))).toBeCloseTo(timing.pace.stationSeconds, 9);
    expect(draw(1, { holdProgress: 0.5 }).since.get(stationId('d'))).toBeCloseTo(timing.pace.stationSeconds + timing.holdSeconds / 2, 9);
  });

  test('highlights the stations a stretch opens as the growth front passes them', () => {
    const { animation, draw } = extension();
    expect(animation.change.kind).toBe('open');
    // Half-way the front has passed C, but C is an infill station: it does not open on red until 1920.
    expect([...draw(0.5).highlighted]).toEqual([]);
    expect([...draw(1).highlighted]).toEqual(['d']);
    // D opened in 1910 under its name then, Old D.
  });

  test('grows out of the network along its track, a head at the front', () => {
    const { animation, draw } = extension();
    const { totalKm } = stretchIn(animation.change);
    const quarter = draw(0.25);
    // Still growing: the piece sent each frame; nothing yet drawn whole.
    expect([quarter.lines.features, quarter.growing.features.length]).toEqual([[], 1]);
    const [growing] = quarter.growing.features;
    expect(growing?.geometry.coordinates[0]).toEqual([ONE_KM, 51.5]);
    // A quarter of its time in, as far as the front has run then, east of B.
    const quarterKm = frontKmAt(animation.timing.drawSeconds / 4, animation.timing, totalKm);
    expect(growing?.geometry.coordinates.at(-1)?.[0]).toBeCloseTo(ONE_KM + (quarterKm / totalKm) * 2 * ONE_KM, 4);
    expect(growing?.properties).toMatchObject({ color: '#ff0000', highlight: 1 });
    expect(quarter.heads.features.map(head => head.geometry.coordinates)).toEqual([growing?.geometry.coordinates.at(-1)]);
    expect(quarter.heads.features[0]?.properties).toEqual({ color: '#ff0000' });
    // Fully drawn: both segments whole, no head; the highlight fades as it holds, for all of it at once.
    const drawn = draw(1, { holdProgress: 0.25 });
    expect([drawn.lines.features.length, drawn.growing.features]).toEqual([2, []]);
    expect(drawn.heads.features).toEqual([]);
    expect(drawn.highlight).toBe(0.75);
  });

  test('runs through a station that opens later at full pace, and waits at the one it opens', () => {
    const { animation, draw } = extension();
    const pace = GROWTH_PACE['2d'];
    /** Where the front is after some seconds, km past B: the furthest the track is drawn. */
    const frontAt = (seconds: number) =>
      Math.max(
        ...[...draw(seconds / animation.timing.drawSeconds).lines.features, ...draw(seconds / animation.timing.drawSeconds).growing.features].flatMap(feature =>
          feature.geometry.coordinates.map(point => point[0]),
        ),
      ) /
        ONE_KM -
      1;
    // Past C, a km on, without slowing: a tenth of a second covers a tenth of the pace.
    expect(frontAt(0.5) - frontAt(0.4)).toBeCloseTo(pace.kmPerSecond / 10, 1);
    // Waiting at D.
    expect(frontAt(animation.timing.drawSeconds - pace.stationSeconds / 2)).toBeCloseTo(2, 2);
  });

  test('links a station it reaches to the one it changes to as the front gets there, not once the stretch is drawn', () => {
    // D, which red reaches last, changes to A, on the map since 1900.
    const { draw, playback } = extension();
    const early = draw(0.3);
    expect([early.links.features, [...early.linked]]).toEqual([[], []]);
    const reached = draw(1);
    expect(reached.links.features.map(link => link.geometry.coordinates)).toEqual([
      [playback.facts.coordinateOf(stationId('d')), playback.facts.coordinateOf(stationId('a'))],
    ]);
    expect([...reached.linked].toSorted(byCodeUnits)).toEqual(['a', 'd']);
  });
});

describe('StepAnimation, closing track', () => {
  test('sweeps a suspension into its ghost, and a return out of it, half the stretch at half the time', () => {
    /**
     * How much of a stretch is drawn at a moment of its step, km.
     *
     * @param date - A day before the step.
     * @param progress - How far through its drawing time.
     * @returns The track drawn, km.
     */
    const drawnKm = (date: string, progress: number) => {
      const drawing = stepAfter(tinyNetwork(), date).draw(progress);
      const eastings = [...drawing.lines.features, ...drawing.growing.features].flatMap(feature => feature.geometry.coordinates.map(point => point[0]));
      return eastings.length === 0 ? 0 : (Math.max(...eastings) - Math.min(...eastings)) / ONE_KM;
    };
    // Blue's B – C is a hair short of 1 km.
    expect(drawnKm('1939-01-01', 0.5)).toBeCloseTo(0.5, 1);
    expect(drawnKm('1944-01-01', 0.5)).toBeCloseTo(0.5, 1);
    expect(drawnKm('1944-01-01', 1)).toBeCloseTo(1, 1);
    expect(drawnKm('1939-01-01', 1)).toBe(0);
  });

  test('keeps the stations a spell leaves with no line out of service, its marks showing once its colour has drained', () => {
    // Green runs C – D from 1970, and on to E of its own, suspended there 1980 – 1985: E is left with no line.
    const network = tinyNetwork();
    network.stations[stationId('e')] = { name: 'E', coordinate: [4 * ONE_KM, 51.5] };
    network.segments.push({
      stationA: stationId('d'),
      stationB: stationId('e'),
      lines: { [lineId('green')]: { open: '1970-01-01', suspended: [{ from: '1980-01-01', until: '1985-01-01' }] } },
      coordinates: [
        [3 * ONE_KM, 51.5],
        [4 * ONE_KM, 51.5],
      ],
    });
    const suspended = stepAfter(network, '1979-01-01');
    expect(suspended.animation.change.kind).toBe('suspend');
    expect([[...suspended.draw(0.5).outOfService.keys()], suspended.draw(0.5).fading.size]).toEqual([['e'], 0]);
    expect(suspended.draw(0.5).outOfService.get(stationId('e'))).toBeCloseTo(0.5);
    // Swept, not ridden: E is timed from the drawing's start.
    expect(suspended.draw(0.5).since.get(stationId('e'))).toBeCloseTo(0.5 * suspended.animation.timing.drawSeconds, 9);
    // Its marks show once its colour has drained, as it holds; back, they go as it starts lighting up.
    expect([0.5, 1].map(progress => suspended.draw(progress).marks)).toEqual([expect.closeTo(0), expect.closeTo(0)]);
    expect([0.2, 0.5, 1].map(holdProgress => suspended.draw(1, { holdProgress }).marks)).toEqual([expect.closeTo(0.35, 2), 1, 1]);
    const back = stepAfter(network, '1984-01-01');
    expect(back.animation.change.kind).toBe('resume');
    expect([0, 0.2, 0.5, 1].map(progress => back.draw(progress).marks)).toEqual([1, expect.closeTo(0.65, 2), 0, 0]);
  });

  test('retracts a stretch as one front, from its far end back to the network that stays, at the pace an opening grows', () => {
    // Blue closes D – E alone in 1951: E leaves the map, D stays on red.
    const network = withBranch();
    network.segments.at(-1)!.lines[lineId('blue')]!.close = '1951-01-01';
    const { animation, draw } = stepAfter(network, '1950-06-01');
    const pace = GROWTH_PACE['2d'];
    // A stop at E as it fades, then 1 km back to D.
    expect(animation.timing.drawSeconds).toBeCloseTo(growthSeconds([0], 1, pace));
    const after = (seconds: number) => draw(seconds / animation.timing.drawSeconds);
    // Waiting at E: the track still whole, E half faded.
    const waiting = after(pace.stationSeconds / 2);
    expect(waiting.lines.features.map(feature => feature.geometry.coordinates[0])).toEqual([[3 * ONE_KM, 51.5]]);
    expect(waiting.growing.features).toEqual([]);
    expect(waiting.fading.get(stationId('e'))).toBeCloseTo(0.5);
    // Half-way back: what is left runs from D.
    const half = after(pace.stationSeconds + growthSeconds([], 1, pace) / 2);
    const [left] = half.growing.features.map(feature => feature.geometry.coordinates);
    expect(left?.[0]).toEqual([3 * ONE_KM, 51.5]);
    // D – E is a hair short of 1 km.
    expect(left?.at(-1)?.[0]).toBeCloseTo(3.5 * ONE_KM, 4);
    expect(half.growing.features.every(feature => feature.properties.color === '#0000ff')).toBe(true);
    // Closing track never stands out as new track does.
    expect(half.highlight).toBe(0);
    expect(half.fading.get(stationId('e'))).toBe(0);
    // Gone at the end.
    expect(draw(1).growing.features).toEqual([]);
    expect(draw(1).lines.features).toEqual([]);
  });

  test('times each station it takes off from when its front gets there, the far one first', () => {
    const { animation, draw } = stepAfter(closingToF(), '1950-06-01');
    const { timing } = animation;
    const { totalKm, stations } = stretchIn(animation.change);
    const reachedAt = (station: string) =>
      frontSecondsAt(
        required(
          stations.find(entry => entry.station === station),
          station,
        ).km,
        timing,
        totalKm,
      );
    // F as the front sets off from it; E, a wait and a km on, still to come, and whole until the front gets there.
    const early = draw(0.05);
    expect(early.since.get(stationId('f'))).toBeCloseTo(0.05 * timing.drawSeconds, 9);
    expect(early.since.get(stationId('e'))).toBeLessThan(0);
    expect(early.fading.get(stationId('e'))).toBe(1);
    const half = draw(0.5);
    expect(half.since.get(stationId('f'))! - half.since.get(stationId('e'))!).toBeCloseTo(reachedAt('e') - reachedAt('f'), 9);
    expect(reachedAt('e')).toBeGreaterThan(timing.pace.stationSeconds);
    // E fades as long as the front waits there; D, which red still calls at, never does.
    const atE = (seconds: number) => draw((reachedAt('e') + seconds) / timing.drawSeconds).fading.get(stationId('e'));
    expect(atE(timing.pace.stationSeconds / 2)).toBeCloseTo(0.5, 9);
    expect(draw(1).fading.has(stationId('d'))).toBe(false);
  });

  test('passes a station another line still calls at and leaves it, fading only those it takes off', () => {
    // Green calls at E from 1940, on to G: as blue's D – E – F closes, only F leaves the map.
    const network = closingToF();
    network.stations[stationId('g')] = { name: 'G', coordinate: [4 * ONE_KM, 52.5] };
    network.segments.push({
      stationA: stationId('e'),
      stationB: stationId('g'),
      lines: { [lineId('green')]: { open: '1940-01-01' } },
      coordinates: [
        [4 * ONE_KM, 51.5],
        [4 * ONE_KM, 52.5],
      ],
    });
    const { draw } = stepAfter(network, '1950-06-01');
    expect([0.5, 1].map(progress => [...draw(progress).fading.keys()])).toEqual([['f'], ['f']]);
  });

  test('plays each connected stretch closing on one day as its own step', () => {
    // Blue closes B – C and D – E in 1950: two stretches, apart.
    const { playback } = stepAfter(withBranch(), '1949-01-01');
    const { facts } = playback;
    const closes = facts.changes().filter(change => change.kind === 'close' && change.time === toTimestamp('1950-01-01'));
    const stretchesOf = (change: ChangeInfo) =>
      stretchIn(facts.changeOnMap(change.index)).segments.map(({ segment }) => `${facts.trackOf(segment).stationA}–${facts.trackOf(segment).stationB}`);
    expect(closes.map(stretchesOf)).toEqual([['b–c'], ['e–d']]);
  });
});

describe('StepAnimation, a station opening on its line', () => {
  test('puts the station on its line and highlights it while its step plays, not only once it is over', () => {
    // C opens on red, on track red has run over since 1910.
    const { animation, draw } = stepAfter(tinyNetwork(), '1915-01-01');
    expect(animation.change.kind).toBe('infill');
    const drawing = draw(0.1);
    expect([...drawing.highlighted]).toEqual(['c']);
    expect(drawing.reached.get(stationId('c'))).toEqual(new Map([['red', '#ff0000']]));
    // Timed from its drawing's start.
    expect(drawing.since.get(stationId('c'))).toBeCloseTo(0.1 * animation.timing.drawSeconds, 9);
  });
});

describe('StepAnimation, a station closing', () => {
  test('fades a station its last line stops calling at', () => {
    // D closes on red in 1960; green comes only in 1970.
    const { animation, draw } = stepAfter(tinyNetwork(), '1959-01-01');
    expect(animation.change.kind).toBe('stationClose');
    // Eased: half-way through its time, half gone; its ring timed from its drawing's start.
    expect(draw(0.5).fading).toEqual(new Map([['d', 0.5]]));
    expect(draw(0.5).since.get(stationId('d'))).toBeCloseTo(0.5 * animation.timing.drawSeconds, 9);
  });

  test('keeps a station another line still calls at', () => {
    const network = tinyNetwork();
    network.segments[2]!.lines[lineId('green')]!.open = '1955-01-01';
    const { draw } = stepAfter(network, '1959-01-01');
    expect(draw(0.5).fading.size).toBe(0);
  });
});

describe('StepAnimation, a station closed for a spell', () => {
  test('empties it, out of service for now, and brings it back as a reopening, its card saying each', () => {
    // Both lines calling at B close it for the spell: no line keeps it on the map.
    const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
    const network = tinyNetwork();
    network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
    const closing = stepAfter(network, '1915-01-01');
    expect(closing.animation.change).toMatchObject({ kind: 'stationSuspend', station: 'b', staysServed: false });
    // Eased: half-way through its time, half out of service; never fading off the map.
    expect([[...closing.draw(0.5).outOfService.keys()], closing.draw(0.5).fading.size]).toEqual([['b'], 0]);
    expect(closing.draw(0.5).outOfService.get(stationId('b'))).toBeCloseTo(0.5);
    expect(closing.draw(0.5).changed).toEqual(
      new Map([['b', { kind: 'stationSuspend', station: 'b', time: toTimestamp('1915-03-15'), until: toTimestamp('1926-07-19'), brief: false }]]),
    );
    const reopening = stepAfter(network, '1926-01-01');
    expect(reopening.animation.change).toMatchObject({ kind: 'stationResume', station: 'b', lines: ['red'] });
    expect([...reopening.draw(0.5).highlighted]).toEqual(['b']);
    expect(reopening.draw(0.5).changed).toEqual(
      new Map([['b', { kind: 'stationResume', station: 'b', time: toTimestamp('1926-07-19'), since: toTimestamp('1915-03-15') }]]),
    );
  });

  test("gives a line's stations no card: its caption tells its change", () => {
    const { animation, draw } = stepAfter(tinyNetwork(), '1905-01-01');
    expect(animation.change.kind).toBe('open');
    expect([draw(1).highlighted.size > 0, draw(1).changed.size]).toEqual([true, 0]);
  });
});

describe('StepAnimation, the network under it', () => {
  /**
   * Each kind's first step, as it plays.
   *
   * @param kind - The kind.
   * @returns Its animation.
   */
  const animationOf = (kind: ChangeOnMap['kind']): StepAnimation => {
    const { facts } = playbackOf(asCity(tinyNetwork()));
    const step = facts.changes().find(candidate => candidate.kind === kind)!;
    const change = facts.changeOnMap(step.index);
    return new StepAnimation(change, stepTimingOf(change, '2d'), facts);
  };

  test('an opening, or a return, has its say in the scene from the start: what is on the map makes room for it while the camera gets there', () => {
    for (const kind of ['open', 'resume'] as const)
      expect((['pre', 'draw', 'hold'] as const).map(phase => animationOf(kind).baseAt(phase, 0))).toEqual([STEPPING_BASE, STEPPING_BASE, STEPPING_BASE]);
  });

  test('a closure, or a suspension, leaves the scene as it is while the camera gets there, and has its say as it retracts', () => {
    for (const kind of ['close', 'suspend'] as const) {
      const animation = animationOf(kind);
      expect(animation.baseAt('pre', 0)).toBe(UNTOUCHED_BASE);
      expect(animation.baseAt('draw', 0.5)).toBe(STEPPING_BASE);
      expect(animation.baseAt('hold', 1)).toBe(STEPPING_BASE);
    }
  });

  test('lines blend as they are drawn, eased, and stay blended as they are held, the change having its say; before that, none is and it has none', () => {
    const animation = animationOf('identity');
    expect(animation.baseAt('pre', 0)).toBe(UNTOUCHED_BASE);
    expect(animation.baseAt('draw', 0)).toEqual({ stepping: true, blend: expect.closeTo(0) });
    expect(animation.baseAt('draw', 0.25).blend).toBeLessThan(0.25);
    expect(animation.baseAt('draw', 0.5).blend).toBeCloseTo(0.5);
    expect(animation.baseAt('hold', 1)).toEqual({ stepping: true, blend: 1 });
  });

  test("a station's change leaves the network as it is", () => {
    for (const kind of ['infill', 'stationClose', 'rename'] as const) expect(animationOf(kind).baseAt('draw', 0.5)).toBe(UNTOUCHED_BASE);
  });

  test('says the same as long as the change has the same say and the lines the same blend, and only then', () => {
    const closure = animationOf('close');
    expect(sameBase(closure.baseAt('draw', 0.2), closure.baseAt('hold', 1))).toBe(true);
    expect(sameBase(closure.baseAt('pre', 0), closure.baseAt('draw', 0))).toBe(false);
    const opening = animationOf('open');
    expect(sameBase(opening.baseAt('pre', 0), opening.baseAt('draw', 0.5))).toBe(true);
    expect(sameBase(opening.baseAt('pre', 0), UNTOUCHED_BASE)).toBe(false);
    const blending = animationOf('identity');
    expect(sameBase(blending.baseAt('draw', 0.4), blending.baseAt('draw', 0.4))).toBe(true);
    expect(sameBase(blending.baseAt('draw', 0.4), blending.baseAt('draw', 0.5))).toBe(false);
  });
});

describe('StepAnimation, a station renamed', () => {
  test('highlights the station renamed, its label saying the name it had', () => {
    const { animation, draw, playback } = stepAfter(tinyNetwork(), '1924-01-01');
    expect(animation.change.kind).toBe('rename');
    expect([...draw(0.5).highlighted]).toEqual(['d']);
    // Its ring from its drawing's start, on through the hold.
    expect(draw(1, { holdProgress: 0.5 }).since.get(stationId('d'))).toBeCloseTo(animation.timing.drawSeconds + animation.timing.holdSeconds / 2, 9);
    const { index } = playback.position.step!;
    const formerAt = { cursor: index, time: playback.facts.changes()[index]!.time! };
    expect(draw(0.5).changed).toEqual(new Map([['d', { kind: 'rename', station: 'd', formerAt }]]));
    expect(playback.facts.namesAt(stationId('d'), formerAt).name).toBe('Old D');
  });

  test("plays a day's renames one by one: the first alone, held as long as any", () => {
    const network = tinyNetwork();
    network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
    const { animation, draw, playback } = stepAfter(network, '1924-01-01');
    expect(animation.change.kind).toBe('rename');
    expect([...draw(0.5).highlighted]).toEqual(['b']);
    const formerName = (station: StationId, change: StationChange) => (change.kind === 'rename' ? playback.facts.namesAt(station, change.formerAt).name : null);
    expect([...draw(0.5).changed].map(([station, change]) => [station, formerName(station, change)])).toEqual([['b', 'Old B']]);
    expect(animation.timing.holdSeconds).toBe(CHANGE_PLAYS.rename.holdSeconds);
  });
});

describe('StepAnimation, lines taking their own colour', () => {
  test('draws nothing of its own as a line takes its own identity: the blend is in the network under it', () => {
    const { animation, draw } = stepAfter(tinyNetwork(), '1989-01-01');
    expect(animation.change.kind).toBe('identity');
    const drawing = draw(0.5);
    expect([
      drawing.lines.features,
      drawing.growing.features,
      drawing.heads.features,
      [...drawing.reached],
      [...drawing.highlighted],
      [...drawing.fading],
      [...drawing.changed],
    ]).toEqual([[], [], [], [], [], [], []]);
  });
});
