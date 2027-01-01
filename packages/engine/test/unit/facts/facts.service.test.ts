import type { PlanId } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test } from 'vitest';
import { NetworkFacts } from '../../../src/facts/facts.service';
import { hiddenNetwork } from '../../support/factories/hiddenNetwork.utils';
import { planOnlyNetwork } from '../../support/factories/planOnlyNetwork.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf as plainFactsOf } from '../../support/facts.utils';

/** Today, for every network here. */
const TODAY = toTimestamp('2026-01-01');

/**
 * The tiny network's facts, `red` given a colour of its own for the dark theme.
 *
 * @param plan - A plan to build on it.
 * @returns Its facts.
 */
const factsOf = (plan?: PlanId) => {
  const network = tinyNetwork();
  network.lines[lineId('red')] = { ...network.lines[lineId('red')]!, darkColor: '#ff6666' };
  return NetworkFacts.create(asCity(network), { ...(plan && { plan }), today: TODAY });
};

describe('NetworkFacts', () => {
  test('hides the lines of its networks hidden at first unless asked otherwise, and lists them either way', () => {
    const network = hiddenNetwork();
    const plain = NetworkFacts.create(asCity(network), { today: TODAY });
    expect(plain.hidden).toEqual(['grey']);
    expect(plain.lines().map(line => line.id)).not.toContain('grey');
    expect(plain.findStation('x')).toBeNull();
    expect(plain.stationOfCity('x')).toBe('x');
    expect(plain.stationOfCity('nowhere')).toBeNull();
    expect(plain.networkChoices().map(entry => entry.id)).toEqual(['metro', 'rail']);
    const withRail = NetworkFacts.create(asCity(network), { today: TODAY, hidden: ['blue', 'nowhere'] });
    expect(withRail.hidden).toEqual(['blue']);
    expect(withRail.lines().map(line => line.id)).toEqual(expect.arrayContaining(['grey']));
    expect(withRail.lines().map(line => line.id)).not.toContain('blue');
    expect(withRail.findStation('x')).toBe('x');
    // A plan's own station is the city's only while the plan is built.
    expect(plain.stationOfCity('y')).toBeNull();
    expect(NetworkFacts.create(asCity(network), { today: TODAY, hidden: [], plan: planId('grey-on') }).stationOfCity('y')).toBe('y');
  });

  test('counts what a plan adds from the map today: its stations not on it, and the track it lays', () => {
    const { facts } = plainFactsOf(asCity(tinyNetwork())).plans()[0]!;
    // E and F are new, and so is D: red ran through it past its closing, and the plan calls there.
    expect(facts.stations).toBe(3);
    // D – E alone: F only splits B – C.
    expect(facts.km).toBeCloseTo(1, 1);
    expect(facts.lines).toEqual([{ id: 'red', name: 'Red', fullName: null, otherNames: ['Червона лінія'], color: { light: '#ff0000', dark: '#ff0000' } }]);
    const [first] = NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY }).plans();
    expect(first?.facts.stations).toBe(3);
    // A–B is 0.01° of longitude at 50° N, B–C a little more: about 2 km in all.
    expect(first?.facts.km).toBeGreaterThan(1.8);
    expect(first?.facts.km).toBeLessThan(2.2);
  });

  test('takes a line out for the years it was drawn as a line hidden, going as what it was, back as itself', () => {
    const network = tinyNetwork();
    // Green, on C – D from 1970, drawn as red until 1975, then as blue until 1990.
    network.lines[lineId('green')] = {
      ...network.lines[lineId('green')]!,
      aliases: [
        { until: '1975-01-01', as: lineId('red'), text: 'Green runs as Blue' },
        { until: '1990-01-01', as: lineId('blue'), text: 'Green becomes its own line' },
      ],
    };
    const facts = NetworkFacts.create(asCity(network), { today: TODAY, hidden: ['blue'] });
    const titlesIn = (year: number) =>
      facts
        .changes()
        .filter(change => change.time !== null && new Date(change.time).getUTCFullYear() === year)
        .map(change => [change.lineNames.name, change.kind, change.extension]);
    expect(titlesIn(1975)).toEqual([['Red', 'close', false]]);
    expect(titlesIn(1990)).toEqual([
      ['Pink', 'identity', false],
      ['Green', 'open', false],
    ]);
    expect(facts.lines().find(line => line.id === 'green')?.opened).toBe(toTimestamp('1990-01-01'));
  });

  test('shows the network as built when its plan builds only on lines hidden', () => {
    const facts = NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY, plan: planId('grey-on') });
    expect(facts.plan).toBeNull();
    expect(NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY, plan: planId('grey-on'), hidden: [] }).plan).toBe('grey-on');
  });

  test('is asked of its city: shown one way, one network, made once, whatever day it is; shown another, another', () => {
    const city = asCity(hiddenNetwork());
    const segment = segmentId('a', 'b');
    const track = NetworkFacts.create(city, { today: TODAY }).trackOf(segment);
    expect(NetworkFacts.create(city, { today: toTimestamp('2030-01-01') }).trackOf(segment)).toBe(track);
    expect(NetworkFacts.create(city, { plan: planId('extension'), today: TODAY }).trackOf(segment)).not.toBe(track);
    expect(NetworkFacts.create(city, { hidden: [], today: TODAY }).trackOf(segment)).not.toBe(track);
  });

  test('runs from its first date to today, or to its last dated change after it', () => {
    expect(factsOf().range).toEqual({ start: toTimestamp('1899-01-01'), end: TODAY, today: TODAY });
  });

  test('tells of a line on its own as its list does: its names, its network, its colours and the day it opened', () => {
    const facts = factsOf();
    expect(facts.lines().map(line => facts.line(line.id))).toEqual(facts.lines());
    expect(facts.line(lineId('red'))).toMatchObject({
      id: 'red',
      name: 'Red',
      fullName: null,
      otherNames: ['Червона лінія'],
      network: 'metro',
      color: { light: '#ff0000', dark: '#ff6666' },
      opened: toTimestamp('1900-01-01'),
    });
  });

  test("orders lines as the network does: the order they lie side by side in, a station's colour its first's", () => {
    const facts = factsOf();
    const order = facts.lines().map(line => line.id);
    expect(order.toReversed().toSorted((first, second) => facts.compareLines(first, second))).toEqual(order);
    expect(order).toEqual(['red', 'blue', 'pink', 'green']);
    expect(facts.compareLines(lineId('blue'), lineId('blue'))).toBe(0);
  });

  test('colours a line in both themes: its dark colour, if it has one, else its own', () => {
    const facts = factsOf();
    expect(facts.colorOf(lineId('red'))).toEqual({ light: '#ff0000', dark: '#ff6666' });
    expect(facts.colorOf(lineId('blue'))).toEqual({ light: '#0000ff', dark: '#0000ff' });
    expect(facts.lines().find(line => line.id === 'red')?.color).toEqual({ light: '#ff0000', dark: '#ff6666' });
    expect(facts.changes()[0]?.color).toEqual({ light: '#ff0000', dark: '#ff6666' });
  });

  test('opens a city on the plan asked for, if it has it; a network never built on its first', () => {
    expect(NetworkFacts.planToOpen(asCity(planOnlyNetwork()), 'second')).toBe('second');
    expect(NetworkFacts.planToOpen(asCity(planOnlyNetwork()), 'nowhere')).toBe('first');
    expect(NetworkFacts.planToOpen(asCity(planOnlyNetwork()), undefined)).toBe('first');
    expect(NetworkFacts.planToOpen(asCity(tinyNetwork()), undefined)).toBeUndefined();
    expect(NetworkFacts.planToOpen(asCity(tinyNetwork()), 'extension')).toBe('extension');
  });

  test("sketches the track open today, a segment by its first line, in both themes' colours", () => {
    expect(factsOf().sketch().lines).toEqual([{ line: 'red', color: { light: '#ff0000', dark: '#ff6666' }, paths: expect.any(Array), dashed: false }]);
    expect(factsOf().sketch().lines[0]?.paths).toHaveLength(3);
  });

  test('frames the network by its track as shown: a plan built on it, but no line hidden', () => {
    const network = tinyNetwork();
    const coordinate = (station: string) => network.stations[stationId(station)]!.coordinate;
    expect(factsOf().extent).toEqual([coordinate('a'), coordinate('d')]);
    expect(factsOf(planId('extension')).extent).toEqual([coordinate('a'), network.plans![planId('extension')]!.stations![stationId('e')]!.coordinate]);
    expect(NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY }).extent).toEqual([coordinate('a'), coordinate('d')]);
    expect(NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY, hidden: [] }).extent).toEqual([coordinate('a'), [0.0576, 51.5]]);
  });

  test("says where a station is, and where a segment's track runs, by its id", () => {
    const network = tinyNetwork();
    const facts = factsOf();
    expect(facts.coordinateOf(stationId('c'))).toEqual(network.stations[stationId('c')]!.coordinate);
    const segment = network.segments[1]!;
    expect(facts.trackOf(segmentId('b', 'c'))).toMatchObject({
      id: 'b~c',
      stationA: segment.stationA,
      stationB: segment.stationB,
      coordinates: segment.coordinates,
      reversedCoordinates: segment.coordinates.toReversed(),
    });
    expect(facts.trackOf(segmentId('b', 'c')).lengthKm).toBeCloseTo(1, 1);
    expect(() => facts.trackOf(segmentId('x', 'y'))).toThrow('Missing segment x~y');
  });

  test('frames a sketch by the track it draws today, not the network that was', () => {
    const network = tinyNetwork();
    // In 2026 only A – B is open: B – C and C – D closed in 1950.
    network.segments[1]!.lines = { [lineId('red')]: { open: '1900-01-01', close: '1950-01-01' } };
    network.segments[2]!.lines = { [lineId('red')]: { open: '1900-01-01', close: '1950-01-01' } };
    const facts = NetworkFacts.create(asCity(network), { today: TODAY });
    expect(facts.sketch().extent).toEqual([network.stations[stationId('a')]!.coordinate, network.stations[stationId('b')]!.coordinate]);
    expect(facts.extent).toEqual([network.stations[stationId('a')]!.coordinate, network.stations[stationId('d')]!.coordinate]);
  });

  test('sketches what is open today, its own today: not a line closed, nor one away for a spell, nor one yet to open', () => {
    const network = tinyNetwork();
    const [first, second, third] = network.segments;
    // In 2026 only A – B is open: B – C closed in 1950, and C – D is away for a spell, until 2030.
    first!.lines = { [lineId('red')]: { open: '1900-01-01' } };
    second!.lines = { [lineId('red')]: { open: '1900-01-01', close: '1950-01-01' } };
    third!.lines = { [lineId('red')]: { open: '1900-01-01', suspended: [{ from: '2020-01-01', until: '2030-01-01' }] } };
    const paths = (today: string) => NetworkFacts.create(asCity(network), { today: toTimestamp(today) }).sketch().lines[0]?.paths;
    expect(paths('2026-01-01')).toEqual([first!.coordinates]);
    expect(paths('2031-01-01')).toEqual([first!.coordinates, third!.coordinates]);
    expect(paths('1940-01-01')).toEqual([first!.coordinates, second!.coordinates, third!.coordinates]);
  });

  test('sketches a line as the map draws it today, whichever line it is drawn as', () => {
    const network = tinyNetwork();
    network.segments[1]!.lines = { [lineId('pink')]: { open: '1900-01-01' } };
    const drawn = (today: string) =>
      NetworkFacts.create(asCity(network), { today: toTimestamp(today) })
        .sketch()
        .lines.map(sketch => sketch.line);
    expect(drawn('1950-01-01')).toEqual(['red']);
    expect(drawn('2026-01-01')).toEqual(['pink', 'red']);
  });

  test('sketches a network never built by its first plan, dashed, and frames it, the network itself having no track to', () => {
    const facts = NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY });
    const [red, ...others] = facts.sketch().lines;
    expect(others).toEqual([]);
    expect(red).toMatchObject({ line: 'red', dashed: true });
    expect(red?.paths).toHaveLength(2);
    // The plan's track curves through B, a hair south of A: its box is its track's, not its stations'.
    const [[west, south], [east, north]] = facts.sketch().extent!;
    expect([west, east, north]).toEqual([30, 30.02, 50.01]);
    expect(south).toBeLessThan(50);
    expect(south).toBeCloseTo(50, 3);
    expect(facts.extent).toBeNull();
  });

  test('counts no station closed for a while today among those a plan adds', () => {
    const network = tinyNetwork();
    const added = () => NetworkFacts.create(asCity(network), { today: TODAY }).plans()[0]?.facts.stations;
    const before = added();
    // C, which the plan runs through, left with no line calling.
    for (const segment of network.segments.slice(1)) segment.lines = { [lineId('red')]: { open: '1910-01-01', suspended: [{ from: '2020-01-01' }] } };
    expect(added()).toBe(before);
  });

  test('answers for the moment it is asked about, and for no other', () => {
    const facts = factsOf();
    const early = facts.asOf(facts.playheads.on(toTimestamp('1905-01-01')));
    const later = facts.asOf(facts.playheads.on(toTimestamp('1935-01-01')));
    expect(
      early
        .stations()
        .map(station => station.id)
        .toSorted(byCodeUnits),
    ).toEqual(['a', 'b']);
    expect(later.stations().map(station => station.id)).toContain('d');
    expect(early.station(stationId('b')).lines.find(line => line.id === 'blue')?.opened).toBe(toTimestamp('1930-01-01'));
    expect(early.routes(stationId('a'), stationId('d'))).toEqual([]);
    expect(later.routes(stationId('a'), stationId('d'))).not.toEqual([]);
  });

  test('answers for today: every dated change on it or before played', () => {
    const facts = factsOf();
    expect(facts.today().stats()).toEqual(facts.asOf(facts.playheads.on(toTimestamp('2026-01-01'))).stats());
  });

  test("names a station as it was called at the moment's date", () => {
    const facts = factsOf();
    expect(facts.asOf(facts.playheads.on(toTimestamp('1915-01-01'))).names(stationId('d')).name).toBe('Old D');
    expect(facts.asOf(facts.playheads.on(toTimestamp('1935-01-01'))).names(stationId('d')).name).toBe('D');
  });

  test('finds a line by a string that may be its id, with its name, and a station by its id; none it does not have', () => {
    const facts = factsOf();
    expect(facts.findLine('red')).toEqual({ id: 'red', name: 'Red' });
    expect(facts.findStation('a')).toBe('a');
    expect(facts.findStation('red')).toBeNull();
    expect(facts.findLine('a')).toBeNull();
    expect(facts.findLine('nowhere')).toBeNull();
    // A key every object has is no line's.
    expect(facts.findLine('constructor')).toBeNull();
  });

  test('grows from the year it has a station, and not at all, nor spans any years, for a network never built', () => {
    expect(
      factsOf()
        .growth()
        ?.years.some(year => year.stations > 0),
    ).toBe(true);
    expect(factsOf().planOnly).toBe(false);
    const planOnly = NetworkFacts.create(asCity(planOnlyNetwork()), { plan: planId('first'), today: TODAY });
    expect(planOnly.growth()).toBeNull();
    expect(planOnly.span()).toBeNull();
    expect(planOnly.planOnly).toBe(true);
  });

  test('spans the history from the day it opened to its last dated change, a plan built on it left out', () => {
    // Pre A was renamed before anything opened; pink became a line of its own last.
    expect(factsOf().span()).toEqual({ from: toTimestamp('1900-01-01'), to: toTimestamp('1990-01-01') });
    expect(factsOf(planId('extension')).span()).toEqual(factsOf().span());
  });

  test('lists every plan with what it would add, whichever plan is built', () => {
    const plans = factsOf(planId('extension')).plans();
    expect(plans).toEqual(factsOf().plans());
    expect(plans.map(plan => plan.id)).toEqual(keysOf(tinyNetwork().plans ?? {}));
    expect(plans[0]?.facts.stations).toBeGreaterThan(0);
  });

  test('counts what a plan adds to the network it is laid on, every dated change done, whatever day today is', () => {
    // Today in 1905, C and D are yet to open: the plan, which reaches them, adds no more for it.
    const early = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('1905-01-01') });
    expect(early.plans()).toEqual(NetworkFacts.create(asCity(tinyNetwork()), { today: TODAY }).plans());
  });

  test('gives a line and a plan their names in other languages, those the same as the English left out', () => {
    const network = tinyNetwork();
    network.lines[lineId('red')] = { ...network.lines[lineId('red')]!, names: { uk: 'Червона лінія', pl: 'Red' } };
    const [first, ...others] = keysOf(network.plans ?? {});
    network.plans![first!] = { ...network.plans![first!]!, names: { uk: 'Продовження' } };
    const facts = NetworkFacts.create(asCity(network), { today: TODAY });
    expect(facts.lines().find(line => line.id === 'red')?.otherNames).toEqual(['Червона лінія']);
    expect(facts.lines().find(line => line.id === 'blue')?.otherNames).toEqual([]);
    expect(facts.plans().map(plan => plan.otherNames)).toEqual([['Продовження'], ...others.map(() => [])]);
  });

  test('gives a plan what a video says over it and as it ends on it, sentence by sentence, and a plan with none nothing', () => {
    const network = tinyNetwork();
    const [first, ...others] = keysOf(network.plans ?? {});
    network.plans![first!] = { ...network.plans![first!]!, narration: ['The city plans it.', 'It runs on to E.'], closing: ['It adds a station.'] };
    const facts = NetworkFacts.create(asCity(network), { today: TODAY });
    expect(facts.plans().map(plan => plan.narration)).toEqual([['The city plans it.', 'It runs on to E.'], ...others.map(() => [])]);
    expect(facts.plans().map(plan => plan.closing)).toEqual([['It adds a station.'], ...others.map(() => [])]);
  });

  test("gives how the videos' voice says the city's names, and nothing for a city that gives none", () => {
    const network = tinyNetwork();
    expect(NetworkFacts.create(asCity(network), { today: TODAY }).pronunciations()).toEqual({});
    network.pronunciations = { Gocław: 'ɡˈɔtswɑf' };
    expect(NetworkFacts.create(asCity(network), { today: TODAY, plan: planId('extension') }).pronunciations()).toEqual({ Gocław: 'ɡˈɔtswɑf' });
  });

  test('sums the network up as stored, whichever plan is built', () => {
    expect(factsOf(planId('extension')).summary()).toEqual(factsOf().summary());
    expect(factsOf().summary()).toMatchObject({ plans: keysOf(tinyNetwork().plans ?? {}).length, planOnly: false });
  });

  test('sums a network with a history up as today counts it: its city, its brands, when it opened, what is open, closed stations left out', () => {
    // Blue has gone, and D closed on red with green passing it by: red, pink, green; A, B, C.
    expect(factsOf().summary()).toEqual({
      name: 'Test',
      country: 'Testland',
      networks: ['Metro'],
      openedYear: 1900,
      planOnly: false,
      plans: 1,
      lines: 3,
      stations: 3,
    });
    const { stations, lines } = factsOf().today().stats();
    expect(factsOf().summary()).toMatchObject({ stations, lines });
  });

  test('tells the change it opened with, its year the summary gives, and none for a network never built', () => {
    // Red's first stretch, A – B, in 1900, grown from B, nearer the network's centre; pink's beside it plays after.
    expect(factsOf().opening()).toMatchObject({ index: 0, kind: 'open', time: toTimestamp('1900-01-01'), line: 'red', stations: ['b', 'a'] });
    // A plan's opening has no date: it is not when the network opened.
    expect(NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY, plan: planId('first') }).opening()).toBeNull();
  });

  test('sums up a network never built by its first plan, whichever is built', () => {
    const summary = { openedYear: null, planOnly: true, plans: 2, lines: 1, stations: 3 };
    expect(NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY }).summary()).toMatchObject(summary);
    expect(NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY, plan: planId('first') }).summary()).toMatchObject(summary);
    expect(NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY, plan: planId('second') }).summary()).toMatchObject(summary);
  });

  test('answers for the network as built: today, whichever plan is built on it', () => {
    expect(factsOf(planId('extension')).built().stats()).toEqual(factsOf().today().stats());
  });

  test('answers for a network never built as its first plan whole, as its summary counts it, whichever plan is built', () => {
    const summary = NetworkFacts.create(asCity(planOnlyNetwork()), { today: TODAY }).summary();
    for (const plan of [undefined, planId('first'), planId('second')]) {
      const built = NetworkFacts.create(asCity(planOnlyNetwork()), { ...(plan && { plan }), today: TODAY }).built();
      expect(built.stats(), String(plan)).toMatchObject({ lines: summary.lines, stations: summary.stations });
      expect([...built.linesOpened()], String(plan)).toEqual([lineId('red')]);
    }
  });

  test('leaves out of its sums the lines hidden, and the stations only they call at', () => {
    expect(NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY }).summary()).toMatchObject({ lines: 3, stations: 3 });
    expect(NetworkFacts.create(asCity(hiddenNetwork()), { today: TODAY, hidden: [] }).summary()).toMatchObject({ lines: 4, stations: 5 });
  });

  test('gives the stops either side of a station on each of its lines, as at the moment', () => {
    const facts = factsOf();
    expect(
      facts
        .asOf(facts.playheads.on(toTimestamp('1935-01-01')))
        .directions(stationId('c'))
        .get(lineId('red')),
    ).toEqual([{ previous: { id: 'b', towards: 'a' }, next: { id: 'd', towards: null } }]);
  });

  test('builds a plan on the network: its changes play last', () => {
    const plain = factsOf();
    const planned = factsOf(planId('extension'));
    expect(planned.plan).toBe('extension');
    expect(planned.changes().length).toBeGreaterThan(plain.changes().length);
    const changes = planned.changes();
    // Each at its place in the history: the changes done before it.
    expect(changes.map(change => change.index)).toEqual([...changes.keys()]);
    expect(changes[0]).toMatchObject({
      kind: 'open',
      time: toTimestamp('1900-01-01'),
      extension: false,
      lineNames: { name: 'Red', fullName: null },
      color: { light: '#ff0000' },
    });
    expect(changes.slice(-2).map(change => change.time)).toEqual([null, null]);
    // Red runs on from D, where it has stopped calling: the extension is named from C, its last stop.
    expect(changes.at(-2)).toMatchObject({
      extension: true,
      lineNames: { name: 'Red', fullName: null },
      subject: { kind: 'stretch', from: stationId('c'), to: stationId('e') },
    });
  });

  test('names a station as it was called at a playhead: around a change, as the change leaves it, and as it was before', () => {
    const facts = factsOf();
    const names = (change: number, before = false) =>
      facts.namesAt(stationId('d'), before ? facts.playheads.before(change) : facts.playheads.after(change + 1));
    const opening = facts.changes().find(change => change.stations.includes(stationId('d')) && change.kind === 'open');
    const renamed = facts.changes().find(change => change.kind === 'rename' && change.stations.includes(stationId('d')));
    // D opened in 1910 as Old D, and was renamed D in 1925.
    expect(names(opening!.index)).toEqual({ name: 'Old D', otherNames: ['Старий Д'] });
    expect(names(renamed!.index, true)).toEqual({ name: 'Old D', otherNames: ['Старий Д'] });
    expect(names(renamed!.index)).toEqual({ name: 'D', otherNames: ['Д'] });
  });

  test('names each station a day renames from its own change on, as each comes one at a time', () => {
    const network = tinyNetwork();
    network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
    network.stations[stationId('c')]!.formerNames = [{ name: 'Old C', until: '1925-01-01' }];
    const facts = NetworkFacts.create(asCity(network), { today: TODAY });
    for (const station of [stationId('b'), stationId('c')]) {
      const renamed = facts.changes().find(change => change.kind === 'rename' && change.stations.includes(station))!;
      expect(facts.namesAt(station, facts.playheads.before(renamed.index)).name).toMatch(/^Old /);
      expect(facts.namesAt(station, facts.playheads.after(renamed.index + 1)).name).not.toMatch(/^Old /);
    }
  });
});
