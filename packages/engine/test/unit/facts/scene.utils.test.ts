import type { Network, SegmentId, SegmentLine } from '@raillineage/parser/network.types';
import { asCity, asNetwork, lineId, networkId, planId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { fromEntriesOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import type { NetworkFacts } from '../../../src/facts/facts.service';
import type { StepKind } from '../../../src/facts/facts.types';
import type { Scene } from '../../../src/facts/scene.types';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf } from '../../support/facts.utils';

/**
 * The tiny network with green also on a branch from D to a station E of its own, opening in 1970.
 *
 * @param dates - Green's dates there after it opens: a spell, or its closing.
 * @returns The network.
 */
const withGreenBranch = (dates: Omit<SegmentLine, 'open'>): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [0.0576, 51.5] };
  network.segments.push({
    stationA: stationId('d'),
    stationB: stationId('e'),
    lines: { [lineId('green')]: { open: '1970-01-01', ...dates } },
    coordinates: [
      [0.0432, 51.5],
      [0.0576, 51.5],
    ],
  });
  return network;
};

/**
 * Two lines side by side between P and Q from 1990, both away for a spell from the same day, 2000 – 2001.
 *
 * @returns The network.
 */
const awayTogether = (): Network => {
  const dates = { open: '1990-01-01', suspended: [{ from: '2000-01-01', until: '2001-01-01' }] };
  return asNetwork({
    meta: { city: 'Test', country: 'Testland', start: '1989-01-01', built: '2026-01-01', attribution: '' },
    networks: { metro: { name: 'Metro' } },
    lines: {
      one: { name: 'One', network: 'metro', mode: 'metro', color: '#ff0000' },
      two: { name: 'Two', network: 'metro', mode: 'metro', color: '#0000ff' },
    },
    stations: { p: { name: 'P', coordinate: [0, 51.5] }, q: { name: 'Q', coordinate: [0.0144, 51.5] } },
    segments: [
      {
        stationA: 'p',
        stationB: 'q',
        coordinates: [
          [0, 51.5],
          [0.0144, 51.5],
        ],
        lines: { one: dates, two: dates },
      },
    ],
  });
};

/**
 * The scene at the end of a day.
 *
 * @param facts - The network's facts.
 * @param date - The day.
 * @returns The scene, no change having its say.
 */
const sceneOn = (facts: NetworkFacts, date: string): Scene => facts.scene({ cursor: facts.playheads.on(toTimestamp(date)).cursor, stepping: false });

/**
 * The scenes either side of a line's first change of a kind having its say: just before it, and as it does.
 *
 * @param facts - The network's facts.
 * @param kind - What the change does.
 * @param line - The line it is about.
 * @returns The scene before it, and as it has its say.
 */
const aroundChange = (facts: NetworkFacts, kind: StepKind, line: string): { before: Scene; playing: Scene } => {
  const change = required(
    facts.changes().find(each => each.kind === kind && each.line === line),
    `${line}'s ${kind}`,
  );
  return { before: facts.scene({ cursor: change.index, stepping: false }), playing: facts.scene({ cursor: change.index, stepping: true }) };
};

/**
 * What a scene's track is on a segment, by line.
 *
 * @param scene - The scene.
 * @param segment - The segment's id.
 * @returns Each line's id and state there.
 */
const trackOn = (scene: Scene, segment: SegmentId): string[] =>
  scene.track.filter(track => track.segment === segment).map(({ line, state }) => `${line.id} ${state}`);

describe('scene.utils', () => {
  test('gathers what is on the map at a date, in the order the track reaches it, its shared track side by side', () => {
    const scene = sceneOn(factsOf(asCity(tinyNetwork())), '1935-01-01');
    expect([...scene.stations.keys()]).toEqual(['a', 'b', 'c', 'd']);
    expect(scene.sideBySide.get(segmentId('b', 'c'))).toEqual(['red', 'blue']);
    // Pink is drawn as red: one line on A – B.
    expect([trackOn(scene, segmentId('a', 'b')), trackOn(scene, segmentId('b', 'c'))]).toEqual([['red open'], ['red open', 'blue open']]);
    expect(scene.stations.get(stationId('b'))?.lines).toEqual([{ id: 'red' }, { id: 'blue' }]);
  });

  test('says who each line is, one identity for every piece of it: one drawn as another that line, its own as its change has its say, from what it was', () => {
    const facts = factsOf(asCity(tinyNetwork()));
    const { before, playing } = aroundChange(facts, 'identity', 'pink');
    expect([before.identities.get(lineId('pink')), playing.identities.get(lineId('pink'))]).toEqual([{ id: 'red' }, { id: 'pink', previousId: 'red' }]);
    expect(sceneOn(facts, '2000-01-01').identities.get(lineId('pink'))).toEqual({ id: 'pink' });
    const pink = playing.identities.get(lineId('pink'));
    const pieces = [...playing.track.map(track => track.line), ...[...playing.stations.values()].flatMap(station => station.lines)].filter(
      line => line.id === 'pink',
    );
    expect(pieces.length).toBeGreaterThan(0);
    expect(pieces.every(line => line === pink)).toBe(true);
  });

  test('says who a line only drawn as is, too: itself', () => {
    const network = tinyNetwork();
    network.lines[lineId('old')] = { name: 'Old', network: networkId('metro'), mode: 'metro', color: '#888888', pseudo: true };
    network.lines[lineId('pink')] = {
      ...network.lines[lineId('pink')]!,
      aliases: [{ until: '1990-01-01', as: lineId('old'), text: 'Pink becomes its own line' }],
    };
    const scene = sceneOn(factsOf(asCity(network)), '1950-01-01');
    expect([scene.identities.get(lineId('old')), scene.identities.get(lineId('pink'))]).toEqual([{ id: 'old' }, { id: 'old' }]);
  });

  test('has the track on the map make room for a line an opening brings, once it has its say, before it is open', () => {
    const { before, playing } = aroundChange(factsOf(asCity(tinyNetwork())), 'open', 'blue');
    expect([before.sideBySide.get(segmentId('b', 'c')), playing.sideBySide.get(segmentId('b', 'c'))]).toEqual([['red'], ['red', 'blue']]);
    expect(trackOn(playing, segmentId('b', 'c'))).toEqual(['red open']);
  });

  test('leaves out the track a closure takes as it has its say, drawn gone, its stations only it served closing', () => {
    const facts = factsOf(asCity(withGreenBranch({ close: '1980-01-01' })));
    const { before, playing } = aroundChange(facts, 'close', 'green');
    expect([trackOn(before, segmentId('d', 'e')), trackOn(playing, segmentId('d', 'e'))]).toEqual([['green open'], ['green gone']]);
    expect([before.stations.get(stationId('e'))?.closing, playing.stations.get(stationId('e'))?.closing]).toEqual([false, true]);
    // E was green's alone: grey under its dot as it fades, and after; D, which green ran through, is not.
    expect([before.gone, playing.gone, sceneOn(facts, '1985-01-01').gone]).toEqual([
      [],
      [{ station: 'e', line: { id: 'green' } }],
      [{ station: 'e', line: { id: 'green' } }],
    ]);
    // It says what the closure leaves it: gone.
    expect(playing.statuses.get(stationId('e'))).toEqual({ kind: 'gone', since: toTimestamp('1980-01-01') });
  });

  test('draws nothing gone where a line runs on, as a closure takes another', () => {
    const { playing } = aroundChange(factsOf(asCity(tinyNetwork())), 'close', 'blue');
    expect(trackOn(playing, segmentId('b', 'c'))).toEqual(['red open']);
  });

  test("has a plan's track planned, and a station only it reaches", () => {
    const facts = factsOf(asCity(tinyNetwork()), planId('extension'));
    const scene = facts.scene({ cursor: facts.playheads.end().cursor, stepping: false });
    expect(scene.track.filter(track => track.state === 'planned').map(track => track.segment)).toEqual(['d~e']);
    // D is long closed on red, and F stands on built track: only E is a plan's alone.
    expect([...scene.stations].filter(([, station]) => station.planned).map(([station]) => station)).toEqual(['e']);
    expect(scene.stations.has(stationId('f'))).toBe(true);
  });

  test('links a transfer once both its stations are served, each an interchange for it, though one line calls at each', () => {
    const facts = factsOf(asCity(tinyNetwork()));
    expect(sceneOn(facts, '1905-01-01').transfers).toEqual([]);
    const linked = sceneOn(facts, '1915-01-01');
    expect(linked.transfers).toEqual([['a', 'd']]);
    expect(['a', 'b', 'd'].map(station => linked.stations.get(stationId(station))?.interchange)).toEqual([true, false, true]);
  });

  test('has track away for a spell paused, its line keeping its side, with its pill and its badge, until its line is back there', () => {
    const facts = factsOf(asCity(tinyNetwork()));
    const awayOn = (date: string) => {
      const scene = sceneOn(facts, date);
      return {
        track: trackOn(scene, segmentId('b', 'c')),
        closures: scene.closures.map(({ line, until, stepping }) => [line.id, until, stepping]),
        badges: scene.badges.map(({ station, line, stepping }) => [station, line.id, stepping]),
        sides: scene.sideBySide.get(segmentId('b', 'c')),
      };
    };
    expect(awayOn('1942-01-01')).toEqual({
      track: ['red open', 'blue paused'],
      closures: [['blue', toTimestamp('1945-01-01'), false]],
      // Beside B, where red still calls.
      badges: [['b', 'blue', false]],
      sides: ['red', 'blue'],
    });
    expect(awayOn('1947-01-01')).toMatchObject({ track: ['red open', 'blue open'], closures: [], badges: [] });
    expect(awayOn('1960-01-01')).toMatchObject({ track: ['red open'], closures: [], badges: [] });
  });

  test('puts a badge beside a station some of whose lines are away, the way their track leaves it, and keeps it an interchange', () => {
    const scene = sceneOn(factsOf(asCity(tinyNetwork())), '1942-01-01');
    // Blue's track from B runs east, to C.
    expect(scene.badges.map(({ at, way }) => [at, way[0]])).toEqual([[[0.0144, 51.5], expect.closeTo(1)]]);
    expect(scene.stations.get(stationId('b'))).toMatchObject({ lines: [{ id: 'red' }], away: [{ id: 'blue' }], interchange: true });
    expect(scene.statuses.get(stationId('b'))).toEqual({ kind: 'partly', away: [{ line: 'blue', until: toTimestamp('1945-01-01') }] });
  });

  test("has the track a suspension takes paused as it has its say, its marks and its stations' statuses the change's", () => {
    const { before, playing } = aroundChange(factsOf(asCity(tinyNetwork())), 'suspend', 'blue');
    expect([trackOn(before, segmentId('b', 'c')), trackOn(playing, segmentId('b', 'c'))]).toEqual([
      ['red open', 'blue open'],
      ['red open', 'blue paused'],
    ]);
    expect(playing.closures.map(closure => closure.stepping)).toEqual([true]);
    // B says what the suspension leaves it, and has its badge, the change's.
    expect([playing.statuses.get(stationId('b'))?.kind, playing.badges.map(badge => badge.stepping)]).toEqual(['partly', [true]]);
    expect([before.statuses.size, before.badges]).toEqual([0, []]);
  });

  test("has a return's marks, its pill and its badges, the change's as it has its say", () => {
    const { before, playing } = aroundChange(factsOf(asCity(tinyNetwork())), 'resume', 'blue');
    const marks = (scene: Scene) => [...scene.closures, ...scene.badges].map(mark => mark.stepping);
    expect([marks(before), marks(playing)]).toEqual([
      [false, false],
      [true, true],
    ]);
    expect(playing.sideBySide.get(segmentId('b', 'c'))).toEqual(['red', 'blue']);
  });

  test('says what each station is, where it is not simply served: partly away, closed with its stretch, or gone', () => {
    const statusesOf = (network: Network, date: string) => fromEntriesOf(sceneOn(factsOf(asCity(network)), date).statuses);
    expect(statusesOf(tinyNetwork(), '1942-01-01')).toEqual({ b: { kind: 'partly', away: [{ line: 'blue', until: toTimestamp('1945-01-01') }] } });
    expect(statusesOf(tinyNetwork(), '1935-01-01')).toEqual({});
    expect(statusesOf(withGreenBranch({ close: '1980-01-01' }), '1985-01-01')).toEqual({ e: { kind: 'gone', since: toTimestamp('1980-01-01') } });
    expect(statusesOf(withGreenBranch({ suspended: [{ from: '1975-01-01', until: '1978-01-01' }] }), '1976-01-01')).toEqual({
      e: { kind: 'closed', until: toTimestamp('1978-01-01') },
    });
  });

  test('keeps a station no line calls at for a spell on the map, out of service, with the lines to call again, until one is back', () => {
    // Green runs on from D to E of its own from 1970, suspended there 1980 – 1985; red and pink stop calling at B 1915 – 1926.
    const network = withGreenBranch({ suspended: [{ from: '1980-01-01', until: '1985-01-01' }] });
    const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
    network.stations[stationId('b')] = { ...required(network.stations[stationId('b')], 'B'), suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
    const facts = factsOf(asCity(network));
    const outOfService = (date: string) =>
      [...sceneOn(facts, date).stations].filter(([, station]) => station.lines.length === 0).map(([station, { away }]) => [station, away]);
    // Pink is drawn as red then: one line.
    expect(outOfService('1920-01-01')).toEqual([['b', [{ id: 'red' }]]]);
    // D, which green runs through without calling, has nothing to come back to.
    expect(outOfService('1982-01-01')).toEqual([['e', [{ id: 'green' }]]]);
    expect(trackOn(sceneOn(facts, '1982-01-01'), segmentId('d', 'e'))).toEqual(['green paused']);
    expect(outOfService('1987-01-01')).toEqual([]);
  });

  test('keeps an interchange one while a suspension takes the last of its lines calling, the others away already', () => {
    const facts = factsOf(asCity(awayTogether()));
    const isInterchange = (scene: Scene) => scene.stations.get(stationId('p'))?.interchange;
    const first = aroundChange(facts, 'suspend', 'one');
    const second = aroundChange(facts, 'suspend', 'two');
    expect([first.before, first.playing, second.before, second.playing, sceneOn(facts, '2000-06-01')].map(isInterchange)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    // Both away, it is out of service, kept by both.
    expect(sceneOn(facts, '2000-06-01').stations.get(stationId('p'))).toMatchObject({ lines: [], away: [{ id: 'one' }, { id: 'two' }] });
  });

  test('works a moment out once, the last few kept', () => {
    const facts = factsOf(asCity(tinyNetwork()));
    const moment = { cursor: facts.playheads.today().cursor, stepping: false };
    const scene = facts.scene(moment);
    expect(facts.scene({ ...moment })).toBe(scene);
    for (let cursor = 0; cursor < 6; cursor++) facts.scene({ cursor, stepping: true });
    expect(facts.scene(moment)).not.toBe(scene);
    expect(facts.scene(moment)).toEqual(scene);
  });
});
