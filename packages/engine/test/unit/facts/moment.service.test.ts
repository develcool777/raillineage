import { asCity, lineId, networkId, planId, stationId } from '@raillineage/parser/testing/ids';
import { entriesOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { statsDrawn } from '../../../src/engine/history.utils';
import { NetworkFacts } from '../../../src/facts/facts.service';
import { loopNetwork } from '../../support/factories/loopNetwork.utils';
import { planOnlyNetwork } from '../../support/factories/planOnlyNetwork.utils';
import { routeNetwork } from '../../support/factories/routeNetwork.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsHiding, factsOf as plainFactsOf, questionsOn } from '../../support/facts.utils';

/**
 * The tiny network's facts, and its questions answered on a date.
 *
 * @param date - The date shown.
 * @returns The questions on the date, and the facts.
 */
const queriesOn = (date: string) => {
  const facts = plainFactsOf(asCity(tinyNetwork()));
  return { queries: questionsOn(facts, toTimestamp(date)), facts };
};

describe('FactsAt', () => {
  test('counts the network as far as a change is drawn, the one count for a playhead', () => {
    const { facts } = queriesOn('1935-01-01');
    const { playheads } = facts;
    const done = facts.asOf(playheads.after(1)).stats();
    const after = facts.asOf(playheads.after(2)).stats();
    expect(after.stations).toBeGreaterThan(done.stations);
    expect(facts.asOf(playheads.after(1, 0.5)).stats()).toEqual(statsDrawn(done, after, 0.5));
    expect(facts.asOf(playheads.after(1, 0.01)).stats().stations).toBeGreaterThan(done.stations);
    expect(facts.asOf(playheads.after(1, 0)).stats()).toEqual(done);
  });

  test('counts a closure down from the moment it reaches the line', () => {
    const { facts } = queriesOn('1935-01-01');
    const { playheads } = facts;
    const sizeAt = (cursor: number, progress = 0) => facts.asOf(playheads.after(cursor, progress)).stats();
    const closure = required(
      facts.changes().find(change => sizeAt(change.index + 1).lines < sizeAt(change.index).lines),
      'a change that closes a line',
    );
    expect(closure.kind).toBe('suspend');
    expect(sizeAt(closure.index, 0.01).lines).toBe(sizeAt(closure.index + 1).lines);
  });

  test('lists every line, with its network, colour and opening as a line of its own', () => {
    const { facts } = queriesOn('1935-01-01');
    expect(facts.lines()).toEqual([
      {
        id: 'red',
        name: 'Red',
        fullName: null,
        otherNames: ['Червона лінія'],
        network: 'metro',
        networkName: 'Metro',
        color: { light: '#ff0000', dark: '#ff0000' },
        opened: toTimestamp('1900-01-01'),
      },
      {
        id: 'blue',
        name: 'Blue',
        fullName: null,
        otherNames: [],
        network: 'metro',
        networkName: 'Metro',
        color: { light: '#0000ff', dark: '#0000ff' },
        opened: toTimestamp('1930-01-01'),
      },
      {
        id: 'pink',
        name: 'Pink',
        fullName: null,
        otherNames: [],
        network: 'metro',
        networkName: 'Metro',
        color: { light: '#ff88cc', dark: '#ff88cc' },
        opened: toTimestamp('1990-01-01'),
      },
      {
        id: 'green',
        name: 'Green',
        fullName: null,
        otherNames: [],
        network: 'metro',
        networkName: 'Metro',
        color: { light: '#00aa00', dark: '#00aa00' },
        opened: toTimestamp('1970-01-01'),
      },
    ]);
  });

  test('says which lines had opened as themselves by the moment, each on the day it did', () => {
    const facts = plainFactsOf(asCity(tinyNetwork()));
    const openedOn = (date: string) => [...questionsOn(facts, toTimestamp(date)).linesOpened()];
    expect(openedOn('1899-06-01')).toEqual([]);
    expect(openedOn('1935-01-01')).toEqual(['red', 'blue']);
    // Drawn as red until then, pink is not a line of its own until the day it parts.
    expect(openedOn('1989-12-31')).toEqual(['red', 'blue', 'green']);
    expect(openedOn('1990-01-01')).toEqual(['red', 'blue', 'pink', 'green']);
  });

  test('runs the trains of the moment: the lines open then, and none before', () => {
    const facts = plainFactsOf(asCity(tinyNetwork()));
    const linesThen = (date: string) =>
      new Set(
        questionsOn(facts, toTimestamp(date))
          .trains()
          .routes.map(({ run }) => run.line),
      );
    expect(linesThen('1899-06-01').size).toBe(0);
    expect([...linesThen('1935-01-01')]).toContain('blue');
    expect([...linesThen('1955-01-01')]).not.toContain('blue');
  });

  test('has every line open in a plan, one only the plan builds among them', () => {
    const network = tinyNetwork();
    const plan = required(network.plans?.[planId('extension')], 'the plan');
    network.lines[lineId('new')] = { name: 'New', network: networkId('metro'), mode: 'metro', color: '#123456' };
    plan.sections.push({ line: lineId('new'), stations: [stationId('a'), stationId('b')] });
    const facts = plainFactsOf(asCity(network), planId('extension'));
    expect([...facts.asOf(facts.playheads.today()).linesOpened()]).not.toContain('new');
    expect([...facts.asOf(facts.playheads.end()).linesOpened()]).toContain('new');
  });

  test("gives a line's stops in order, its length and the changes that made it, its stops named as of the date", () => {
    const { queries, facts } = queriesOn('1915-01-01');
    const red = queries.line(lineId('red'));
    expect(red.branches).toEqual([['a', 'b', 'd']]);
    expect(queries.names(stationId('d'))).toEqual({ name: 'Old D', otherNames: ['Старий Д'] });
    expect(red).toMatchObject({ stations: 3, color: { light: '#ff0000', dark: '#ff0000' } });
    expect(red.km).toBeCloseTo(3, 1);
    const changes = facts.changes();
    expect(red.changes.map(change => changes[change]?.kind)).toContain('open');
    expect(() => queries.line(lineId('purple'))).toThrow('Missing line purple');
  });

  test('says what a line is at the moment: open, closed for a spell, gone for good, or not open yet', () => {
    const statusOn = (date: string, line: string) => queriesOn(date).queries.line(lineId(line)).status;
    expect(statusOn('1935-01-01', 'blue')).toEqual({ kind: 'open' });
    // Blue's one stretch, B – C, is away 1940–1945: the whole line is closed until it is back.
    expect(statusOn('1942-01-01', 'blue')).toEqual({ kind: 'closed', until: toTimestamp('1945-01-01') });
    expect(statusOn('1955-01-01', 'blue')).toEqual({ kind: 'gone', since: toTimestamp('1950-01-01') });
    expect(statusOn('1965-01-01', 'green')).toEqual({ kind: 'notYet' });
    // A line only a plan builds is not open until the plan plays.
    const planned = NetworkFacts.create(asCity(planOnlyNetwork()), { plan: planId('first'), today: toTimestamp('2026-01-01') });
    expect(planned.today().line(lineId('red')).status).toEqual({ kind: 'notYet' });
    expect(planned.asOf(planned.playheads.end()).line(lineId('red')).status).toEqual({ kind: 'open' });
  });

  test("tells a station's lines with their dates, the names it had, and where it changes to", () => {
    const { queries } = queriesOn('1935-01-01');
    // Green reaches D only after D closed: it passes D by, and is not one of its lines.
    expect(queries.station(stationId('d'))).toEqual({
      id: 'd',
      opened: toTimestamp('1910-01-01'),
      lines: [
        {
          id: 'red',
          name: 'Red',
          fullName: null,
          otherNames: ['Червона лінія'],
          color: { light: '#ff0000', dark: '#ff0000' },
          opened: toTimestamp('1910-01-01'),
          closed: toTimestamp('1960-01-01'),
          calls: true,
        },
      ],
      formerNames: [{ name: 'Old D', otherNames: ['Старий Д'], until: toTimestamp('1925-01-01') }],
      // Pink is still drawn as red at A: one line.
      transfers: [
        {
          id: 'a',
          lines: [{ id: 'red', name: 'Red', fullName: null, otherNames: ['Червона лінія'], color: { light: '#ff0000', dark: '#ff0000' } }],
        },
      ],
    });
    // Before it was renamed: its old name, no former ones.
    const early = queriesOn('1915-01-01');
    expect(early.queries.names(stationId('d')).name).toBe('Old D');
    expect(early.queries.station(stationId('d')).formerNames).toEqual([]);
    // A line whose track there closed has closed there; an infill station opened on a line on its own date.
    const later = queriesOn('1955-01-01');
    expect(later.queries.station(stationId('c')).lines).toEqual([
      {
        id: 'red',
        name: 'Red',
        fullName: null,
        otherNames: ['Червона лінія'],
        color: { light: '#ff0000', dark: '#ff0000' },
        opened: toTimestamp('1920-06-01'),
        calls: true,
      },
      {
        id: 'green',
        name: 'Green',
        fullName: null,
        otherNames: [],
        color: { light: '#00aa00', dark: '#00aa00' },
        opened: toTimestamp('1970-01-01'),
        calls: false,
      },
    ]);
  });

  test('dates a station from the day its first line called there, and none for one a plan opens, on track already open too', () => {
    // C opened on red as an infill station in 1920, long before green came.
    expect(queriesOn('1975-01-01').queries.station(stationId('c')).opened).toBe(toTimestamp('1920-06-01'));
    const network = tinyNetwork();
    // F is the plan's, between B and C on red's track, open since 1910: red alone runs there.
    network.segments[1]!.lines = { [lineId('red')]: { open: '1910-01-01' } };
    const planned = questionsOn(plainFactsOf(asCity(network), planId('extension')), 'end');
    expect(planned.station(stationId('e')).opened).toBeNull();
    expect(planned.station(stationId('f'))).toMatchObject({ opened: null, lines: [{ id: 'red', opened: null }] });
  });

  test('dates a station by its first call in every answer, the station, the records and the decades, one closed by the end of its first year too', () => {
    const network = tinyNetwork();
    network.stations[stationId('e')] = { name: 'E', coordinate: [0.0576, 51.5] };
    // Green reaches E late in 1969, and is away from it over the new year.
    network.segments.push({
      stationA: stationId('d'),
      stationB: stationId('e'),
      lines: { [lineId('green')]: { open: '1969-12-01', suspended: [{ from: '1969-12-15', until: '1970-03-01' }] } },
      coordinates: [
        [0.0432, 51.5],
        [0.0576, 51.5],
      ],
    });
    const facts = plainFactsOf(asCity(network));
    const queries = questionsOn(facts, toTimestamp('1975-01-01'));
    expect(queries.station(stationId('e')).opened).toBe(toTimestamp('1969-12-01'));
    expect(queries.records(10).oldest.find(station => station.id === 'e')?.year).toBe(1969);
    expect(facts.growth()?.decades.find(decade => decade.decade === 1960)?.stations).toBe(1);
  });

  test('makes no transfer to a station no line calls at yet', () => {
    const { queries } = queriesOn('1905-01-01');
    expect(queries.station(stationId('a')).transfers).toEqual([]);
  });

  test("finds the network's heart: the station with the most lines to be had, the first the scene lists of those that tie", () => {
    // Blue, green and yellow call at E.
    expect(
      NetworkFacts.create(asCity(routeNetwork()), { today: toTimestamp('2026-01-01') })
        .today()
        .heart(),
    ).toBe(stationId('e'));
    // Pink hidden, red and green call at C, red alone at A and B; green passes D by.
    expect(questionsOn(factsHiding(asCity(tinyNetwork()), [lineId('pink')]), 'end').heart()).toBe(stationId('c'));
    // With pink, A, B and C have two each: A, the first the scene lists.
    const facts = plainFactsOf(asCity(tinyNetwork()));
    const listed = [...facts.scene({ cursor: facts.playheads.end().cursor, stepping: false }).stations.keys()];
    expect(listed.find(station => ['a', 'b', 'c'].includes(station))).toBe('a');
    expect(questionsOn(facts, 'end').heart()).toBe(stationId('a'));
    // Nothing is on the map before the first line opens.
    expect(questionsOn(facts, toTimestamp('1899-06-01')).heart()).toBeNull();
  });

  test("gives the other lines to be had at each of a line's stops: those calling there, then those a transfer away, each once", () => {
    const today = NetworkFacts.create(asCity(routeNetwork()), { today: toTimestamp('2026-01-01') }).today();
    const others = (line: string) => entriesOf(today.line(lineId(line)).interchanges).map(([stop, lines]) => [stop, lines.map(each => each.id)]);
    // Yellow at A, green a walk from B, blue at C; D is red's alone.
    expect(others('red')).toEqual([
      ['a', ['yellow']],
      ['b', ['green']],
      ['c', ['blue']],
    ]);
    // Red a walk from G; blue and yellow at E.
    expect(others('green')).toEqual([
      ['g', ['red']],
      ['e', ['blue', 'yellow']],
    ]);
    expect(today.line(lineId('green')).interchanges[stationId('g')]).toEqual([
      { id: 'red', name: 'red', fullName: null, otherNames: [], color: { light: '#000000', dark: '#000000' } },
    ]);
    // A transfer to a station no line calls at adds nothing: green passes D by, and A has pink alone.
    const tiny = questionsOn(plainFactsOf(asCity(tinyNetwork())), 'end');
    expect(tiny.line(lineId('red')).interchanges[stationId('a')]?.map(line => line.id)).toEqual(['pink']);
  });

  test('lists the stations a line calls at for a search, with their colours', () => {
    const { queries } = queriesOn('1935-01-01');
    expect(queries.stations().map(station => [station.id, queries.names(station.id).name, station.colors])).toEqual([
      // Pink is drawn as red: one colour.
      ['a', 'A', [{ light: '#ff0000', dark: '#ff0000' }]],
      [
        'b',
        'B',
        [
          { light: '#ff0000', dark: '#ff0000' },
          { light: '#0000ff', dark: '#0000ff' },
        ],
      ],
      // Blue runs through C but never called there.
      ['c', 'C', [{ light: '#ff0000', dark: '#ff0000' }]],
      ['d', 'D', [{ light: '#ff0000', dark: '#ff0000' }]],
    ]);
    expect(queries.names(stationId('d')).otherNames).toEqual(['Д']);
    // In 1915 the line passes C by: not one to look for.
    const early = queriesOn('1915-01-01');
    expect(early.queries.stations().map(station => station.id)).toEqual(['a', 'b', 'd']);
  });

  test('counts the lines calling at a station for a search, two of one colour showing it once', () => {
    const network = tinyNetwork();
    network.lines[lineId('blue')]!.color = '#ff0000';
    const stations = questionsOn(plainFactsOf(asCity(network)), toTimestamp('1935-01-01')).stations();
    // Red and blue call at B, both red: two lines, one colour.
    expect(stations.find(station => station.id === 'b')).toEqual({ id: 'b', lines: 2, colors: [{ light: '#ff0000', dark: '#ff0000' }] });
    // Pink is drawn as red at A: one line.
    expect(stations.find(station => station.id === 'a')?.lines).toBe(1);
  });

  test('finds a route between two stations, and none where nothing runs', () => {
    const { queries } = queriesOn('1935-01-01');
    const [route] = queries.routes(stationId('a'), stationId('d'));
    expect(route).toMatchObject({ from: 'a', to: 'd', changes: 0 });
    expect(route?.legs).toEqual([
      expect.objectContaining({
        kind: 'ride',
        line: { id: 'red', name: 'Red', fullName: null, otherNames: ['Червона лінія'], color: { light: '#ff0000', dark: '#ff0000' } },
      }),
    ]);
    expect(route?.segments).toEqual([['a~b', 'b~c', 'c~d']]);
    expect(route?.best).toEqual(['fastest']);
    const before = queriesOn('1899-06-01');
    expect(before.queries.routes(stationId('a'), stationId('d'))).toEqual([]);
  });

  test('offers the ways between two stations fastest first, each with what it is best at', () => {
    const facts = NetworkFacts.create(asCity(routeNetwork()), { today: toTimestamp('2026-01-01') });
    const routes = facts.asOf(facts.playheads.today()).routes(stationId('a'), stationId('e'));
    expect(routes.map(route => route.legs.map(leg => (leg.kind === 'ride' ? leg.line.id : 'walk')))).toEqual([
      ['red', 'blue'],
      ['red', 'walk', 'green'],
      ['yellow'],
    ]);
    expect(routes.map(route => route.best)).toEqual([['fastest'], [], ['fewest-changes']]);
  });

  test('times every station from one, soonest first, each in its band; nothing from a station no line calls at', () => {
    const { queries } = queriesOn('1935-01-01');
    const reach = queries.reach(stationId('a'));
    expect(reach?.from).toBe('a');
    expect(reach?.stations.map(station => station.id)).toEqual(['b', 'c', 'd']);
    expect(reach?.stations.every(station => station.band === 0)).toBe(true);
    const before = queriesOn('1899-06-01');
    expect(before.queries.reach(stationId('a'))).toBeNull();
  });

  test('colours the track a reach gets along, each segment once in its band, only track open at the moment', () => {
    expect(queriesOn('1935-01-01').queries.reach(stationId('a'))?.track).toEqual(['a~b', 'b~c', 'c~d'].map(segment => ({ segment, band: 0 })));
    // Only A–B is open in 1905.
    expect(queriesOn('1905-01-01').queries.reach(stationId('a'))?.track).toEqual([{ segment: 'a~b', band: 0 }]);
  });

  test('tells how the network grew, worked out once, and its records on the date', () => {
    const { queries, facts } = queriesOn('1935-01-01');
    const growth = required(facts.growth() ?? undefined, 'its growth');
    expect(facts.growth()?.years).toBe(growth.years);
    expect(growth.years.slice(0, 2)).toEqual([
      { year: 1899, stations: 0, km: 0, lines: 0 },
      { year: 1900, stations: 2, km: expect.closeTo(1, 1), lines: 1 },
    ]);
    expect(growth.decades.slice(0, 3)).toEqual([
      { decade: 1900, stations: 2 },
      { decade: 1910, stations: 1 },
      { decade: 1920, stations: 1 },
    ]);
    const records = queries.records(2);
    expect(records.oldest.map(station => station.id)).toEqual(['a', 'b']);
    expect(records.busiest[0]).toMatchObject({ id: 'b', lines: [{ id: 'red' }, { id: 'blue' }] });
    expect(records.longest.map(line => line.id)).toEqual(['red', 'blue']);
  });

  test('says a line does not call at a station through a spell closed, and does again after', () => {
    const network = tinyNetwork();
    // Pink, drawn as red, closes with it: on the map, red calls there while either does.
    const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
    network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
    const callsAt = (date: string) =>
      questionsOn(plainFactsOf(asCity(network)), toTimestamp(date))
        .station(stationId('b'))
        .lines.find(line => line.id === 'red')?.calls;
    expect(['1915-01-01', '1920-01-01', '1930-01-01'].map(callsAt)).toEqual([true, false, true]);
  });

  test('dates a line closed at a station when all its track there has, before 1970 too', () => {
    // Blue left B – C in 1950, after a spell away in the 1940s.
    const { queries } = queriesOn('1955-01-01');
    expect(queries.station(stationId('b')).lines).toEqual([
      {
        id: 'red',
        name: 'Red',
        fullName: null,
        otherNames: ['Червона лінія'],
        color: { light: '#ff0000', dark: '#ff0000' },
        opened: toTimestamp('1900-01-01'),
        calls: true,
      },
      {
        id: 'blue',
        name: 'Blue',
        fullName: null,
        otherNames: [],
        color: { light: '#0000ff', dark: '#0000ff' },
        opened: toTimestamp('1930-01-01'),
        closed: toTimestamp('1950-01-01'),
        calls: false,
      },
    ]);
  });

  test("lists a plan's undated line at a station of its own, and a former name from the day it was dropped", () => {
    const queries = questionsOn(plainFactsOf(asCity(tinyNetwork()), planId('extension')), 'end');
    expect(queries.station(stationId('e')).lines).toEqual([
      { id: 'red', name: 'Red', fullName: null, otherNames: ['Червона лінія'], color: { light: '#ff0000', dark: '#ff0000' }, opened: null, calls: true },
    ]);
    const renamed = queriesOn('1925-01-01');
    expect(renamed.queries.station(stationId('d')).formerNames.map(former => former.name)).toEqual(['Old D']);
  });

  test("names a station by the renames played, as the map does: one later in the day's keeps its old name until its step", () => {
    const network = tinyNetwork();
    network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
    const facts = plainFactsOf(asCity(network));
    const [, second] = facts.changes().filter(change => change.kind === 'rename');
    // Both on one day: the first done, the second not yet.
    const between = facts.asOf(facts.playheads.before(second!.index));
    expect(between.names(stationId('d')).name).toBe('Old D');
    expect(between.station(stationId('d')).formerNames).toEqual([]);
    const after = facts.asOf(facts.playheads.after(second!.index + 1));
    expect(after.station(stationId('d')).formerNames.map(former => former.name)).toEqual(['Old D']);
  });

  test("keeps a line's changes to its own", () => {
    const { queries, facts } = queriesOn('1935-01-01');
    const blueOpens = facts.changes().find(change => change.kind === 'open' && change.line === 'blue')!.index;
    expect(queries.line(lineId('red')).changes).not.toContain(blueOpens);
    expect(queries.line(lineId('blue')).changes).toContain(blueOpens);
  });

  test('ranks the records: oldest by the day each opened then name, busiest by lines, longest by km, lines with no track left out', () => {
    const { queries } = queriesOn('1935-01-01');
    const records = queries.records(10);
    expect(records.oldest.map(station => [station.id, station.year])).toEqual([
      ['a', 1900],
      ['b', 1900],
      ['d', 1910],
      ['c', 1920],
    ]);
    expect(records.busiest.map(station => station.id)).toEqual(['b', 'a', 'c', 'd']);
    // Green has no track yet, and pink is drawn as red: neither is a line to rank.
    expect(records.longest.map(line => line.id)).toEqual(['red', 'blue']);
  });

  describe('says what the map draws at the moment', () => {
    /** The small network with pink, drawn as red until 1990, running on from B to C, where red does not. */
    const partedNetwork = () => {
      const network = tinyNetwork();
      network.segments[1]!.lines = { [lineId('pink')]: { open: '1910-01-01' } };
      network.stations[stationId('c')] = { ...network.stations[stationId('c')]!, infill: { [lineId('pink')]: '1911-01-01' } };
      return network;
    };
    const asked = (year: string) => questionsOn(plainFactsOf(asCity(partedNetwork())), toTimestamp(year));

    test("lists a station's lines as drawn: a line drawn as another is that line, dated from the first of them", () => {
      expect(asked('1935-01-01').station(stationId('b')).lines).toEqual([
        {
          id: 'red',
          name: 'Red',
          fullName: null,
          otherNames: ['Червона лінія'],
          color: { light: '#ff0000', dark: '#ff0000' },
          opened: toTimestamp('1900-01-01'),
          calls: true,
        },
      ]);
      expect(
        asked('1995-01-01')
          .station(stationId('b'))
          .lines.map(line => line.id),
      ).toEqual(['red', 'pink']);
    });

    test('gives a line as drawn: asked for one drawn as it, the whole of what the map shows', () => {
      const then = asked('1935-01-01');
      expect(then.line(lineId('pink'))).toEqual(then.line(lineId('red')));
      expect(then.line(lineId('pink'))).toMatchObject({ id: 'red', name: 'Red', stations: 4, branches: [expect.any(Array)] });
      expect(then.line(lineId('pink')).km).toBeCloseTo(3, 1);
      const later = asked('1995-01-01');
      expect(later.line(lineId('pink'))).toMatchObject({ id: 'pink', stations: 3 });
    });

    test('takes in the changes of every line it draws', () => {
      const facts = plainFactsOf(asCity(partedNetwork()));
      const then = questionsOn(facts, toTimestamp('1935-01-01')).line(lineId('red'));
      const changes = facts.changes();
      // A line redrawn as its own is told in the data's own words.
      const redrawn = then.changes.flatMap(change => {
        const subject = changes[change]?.subject;
        return subject?.kind === 'words' ? [subject.text] : [];
      });
      expect(redrawn).toEqual(['Pink becomes its own line']);
    });

    test('gives the stops either side on a line as drawn', () => {
      const then = asked('1935-01-01').directions(stationId('b'));
      expect([...then.keys()]).toEqual(['red']);
      expect(then.get(lineId('red'))).toEqual([{ previous: { id: 'a', towards: null }, next: { id: 'c', towards: 'd' } }]);
    });

    test('names a route as drawn', () => {
      expect(asked('1935-01-01').routes(stationId('a'), stationId('c'))[0]?.legs).toMatchObject([{ line: { id: 'red', name: 'Red' } }]);
      expect(asked('1995-01-01').routes(stationId('a'), stationId('c'))[0]?.legs).toMatchObject([{ line: { id: 'pink', name: 'Pink' } }]);
    });

    test('ranks a line as drawn, its track once', () => {
      const [red, ...others] = asked('1935-01-01').records(5).longest;
      expect(red?.id).toBe('red');
      expect(red?.km).toBeCloseTo(3, 1);
      expect(others.map(line => line.id)).toEqual([]);
    });

    test('asks a line that only others are drawn as like any other', () => {
      const network = tinyNetwork();
      network.lines[lineId('shared')] = {
        name: 'Shared',
        fullName: 'Shared track',
        network: network.lines[lineId('red')]!.network,
        mode: 'metro',
        color: '#123456',
        pseudo: true,
      };
      network.lines[lineId('blue')] = { ...network.lines[lineId('blue')]!, aliases: [{ until: '1948-01-01', as: lineId('shared'), text: 'Blue on its own' }] };
      const then = questionsOn(plainFactsOf(asCity(network)), toTimestamp('1935-01-01'));
      expect(then.line(lineId('shared'))).toMatchObject({ id: 'shared', opened: toTimestamp('1930-01-01'), km: expect.closeTo(1, 1) });
      expect(then.station(stationId('b')).lines.map(line => [line.id, line.name, line.fullName])).toEqual([
        ['red', 'Red', null],
        ['shared', 'Shared', 'Shared track'],
      ]);
    });
  });

  test('gives a one-way line only the stop its trains go on to, and both on a line that runs both ways', () => {
    const today = plainFactsOf(asCity(loopNetwork())).today();
    const stops = today.directions(stationId('a'));
    expect(stops.get(lineId('clockwise'))).toMatchObject([{ previous: null, next: { id: 'c' } }]);
    expect(stops.get(lineId('anticlockwise'))).toMatchObject([{ previous: null, next: { id: 'b' } }]);
    const round = today.line(lineId('clockwise')).branches[0];
    expect(round?.slice(0, 3)).toEqual(['a', 'c', 'b']);
  });
});
