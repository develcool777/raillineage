import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import type { ChangeOnMap } from '../../../src/facts/changeOnMap.types';
import type { NetworkFacts } from '../../../src/facts/facts.service';
import type { StepKind } from '../../../src/facts/facts.types';
import { awayWithNoReturn, tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf } from '../../support/facts.utils';

/** About 1 km of longitude at 51.5° north, the tiny network's latitude. */
const ONE_KM = 0.0144;

/**
 * A change on a day, as the map plays it.
 *
 * @param facts - The network's facts.
 * @param date - The day.
 * @param kind - What the change does.
 * @returns The change on the map: the first of its kind that day.
 */
const changeOn = (facts: NetworkFacts, date: string, kind: StepKind): ChangeOnMap =>
  facts.changeOnMap(
    required(
      facts.changes().find(change => change.time === toTimestamp(date) && change.kind === kind),
      `the ${kind} on ${date}`,
    ).index,
  );

/**
 * The tiny network with blue on from D to a station E of its own, 1 km east, from 1930 until it closes
 * there alone in 1951: E leaves the map, D stays on red.
 *
 * @returns The network.
 */
const withBlueToE = (): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [4 * ONE_KM, 51.5] };
  network.segments.push({
    stationA: stationId('d'),
    stationB: stationId('e'),
    lines: { [lineId('blue')]: { open: '1930-01-01', close: '1951-01-01' } },
    coordinates: [
      [3 * ONE_KM, 51.5],
      [4 * ONE_KM, 51.5],
    ],
  });
  return network;
};

describe('changeOnMap.utils', () => {
  test("gives an opening's stretch as its front runs: from the network, segment by segment, stopping at each station it opens", () => {
    expect(changeOn(factsOf(asCity(tinyNetwork())), '1910-01-01', 'open')).toMatchObject({
      kind: 'open',
      brief: false,
      stationChanges: [],
      stretch: {
        segments: [
          { segment: 'b~c', fromStationA: true, startKm: 0, lines: ['red'] },
          { segment: 'c~d', fromStationA: true, startKm: expect.closeTo(1, 1), lines: ['red'] },
        ],
        totalKm: expect.closeTo(2, 1),
        // C opens on red only in 1920: the front runs through it.
        stations: [
          { station: 'b', km: 0, stop: false, lines: ['red'] },
          { station: 'c', km: expect.closeTo(1, 1), stop: false, lines: [] },
          { station: 'd', km: expect.closeTo(2, 1), stop: true, lines: ['red'] },
        ],
        path: [{ segment: 'b~c' }, { segment: 'c~d' }],
        planned: false,
        // D changes to A, on the map since 1900.
        transfers: [['d', 'a']],
      },
    });
  });

  test('names the lines as drawn, each once: a line drawn as another adds none of its own', () => {
    // Pink opens A – B with red, drawn as red until 1990.
    expect(changeOn(factsOf(asCity(tinyNetwork())), '1900-01-01', 'open')).toMatchObject({
      stretch: { segments: [{ segment: 'a~b', lines: ['red'] }], stations: [{ lines: ['red'] }, { lines: ['red'] }] },
    });
  });

  test('gives the one way a camera follows: from where the stretch starts, segment after segment, track joining it twice growing beside it', () => {
    // Red's 1910 stretch also loops from B round to D, through a point a km north of C.
    const network = tinyNetwork();
    network.segments.push({
      stationA: stationId('b'),
      stationB: stationId('d'),
      lines: { [lineId('red')]: { open: '1910-01-01' } },
      coordinates: [
        [ONE_KM, 51.5],
        [2 * ONE_KM, 51.509],
        [3 * ONE_KM, 51.5],
      ],
    });
    expect(changeOn(factsOf(asCity(network)), '1910-01-01', 'open')).toMatchObject({
      stretch: { segments: [{ segment: 'b~c' }, { segment: 'c~d' }, { segment: 'b~d' }], path: [{ segment: 'b~c' }, { segment: 'c~d' }] },
    });
  });

  test('links no transfer the map had linked already, nor one to a station off the map', () => {
    const network = tinyNetwork();
    network.transfers = [...(network.transfers ?? []), { stationA: stationId('b'), stationB: stationId('c') }];
    const facts = factsOf(asCity(network));
    // In 1910 C is off the map, red running through it; by 1930 both are on red, linked.
    expect(changeOn(facts, '1910-01-01', 'open')).toMatchObject({ stretch: { transfers: [['d', 'a']] } });
    expect(changeOn(facts, '1930-01-01', 'open')).toMatchObject({ kind: 'open', stretch: { transfers: [] } });
  });

  test("gives a closure's stretch as it would grow from the network that stays, stopping where it takes a station off the map", () => {
    expect(changeOn(factsOf(asCity(withBlueToE())), '1951-01-01', 'close')).toMatchObject({
      kind: 'close',
      stretch: {
        segments: [{ segment: 'd~e', fromStationA: true, startKm: 0, lines: ['blue'] }],
        stations: [
          { station: 'd', km: 0, stop: false, lines: ['blue'] },
          { station: 'e', km: expect.closeTo(1, 1), stop: true, lines: ['blue'] },
        ],
        path: [{ segment: 'd~e' }],
        transfers: [],
      },
    });
  });

  test("says a spell's suspension and its return play as one moment when nothing comes between them", () => {
    const facts = factsOf(asCity(tinyNetwork()));
    expect([changeOn(facts, '1940-01-01', 'suspend'), changeOn(facts, '1945-01-01', 'resume')]).toMatchObject([
      { kind: 'suspend', brief: true, stationChanges: [] },
      { kind: 'resume', brief: true, stationChanges: [] },
    ]);
  });

  test("says a plan's track is a plan's, not the built track a plan brings back", () => {
    const facts = factsOf(asCity(awayWithNoReturn()), planId('extension'));
    const planned = facts
      .changes()
      .filter(change => change.time === null)
      .map(change => facts.changeOnMap(change.index));
    expect(planned).toContainEqual(expect.objectContaining({ kind: 'open', stretch: expect.objectContaining({ planned: true }) }));
    expect(planned).toContainEqual(expect.objectContaining({ kind: 'resume', stretch: expect.objectContaining({ planned: false }) }));
    expect(planned).not.toContainEqual(expect.objectContaining({ kind: 'open', stretch: expect.objectContaining({ planned: false }) }));
  });

  test('gives a station opening on lines running through it the lines that call there once it has', () => {
    const change = changeOn(factsOf(asCity(tinyNetwork())), '1920-06-01', 'infill');
    expect(change).toEqual({ kind: 'infill', index: change.index, brief: false, stationChanges: [], station: 'c', lines: ['red'] });
  });

  test('says whether a station its lines stop calling at stays served by another', () => {
    expect(changeOn(factsOf(asCity(tinyNetwork())), '1960-01-01', 'stationClose')).toMatchObject({
      station: 'd',
      staysServed: false,
      stationChanges: [{ kind: 'stationClose', station: 'd' }],
    });
    // Green on C – D from 1955, before red stops calling at D.
    const network = tinyNetwork();
    network.segments[2]!.lines[lineId('green')]!.open = '1955-01-01';
    expect(changeOn(factsOf(asCity(network)), '1960-01-01', 'stationClose')).toMatchObject({ station: 'd', staysServed: true });
  });

  test('gives a rename its station, and the card at it', () => {
    const change = changeOn(factsOf(asCity(tinyNetwork())), '1925-01-01', 'rename');
    expect(change).toEqual({
      kind: 'rename',
      index: change.index,
      brief: false,
      station: 'd',
      stationChanges: [{ kind: 'rename', station: 'd', formerAt: { cursor: change.index, time: toTimestamp('1925-01-01') } }],
    });
  });

  test('gives lines taking their own colour their track on the map, not track they open later', () => {
    // Pink reaches C – D only in 2000, after it took its own colour.
    const network = tinyNetwork();
    network.segments[2]!.lines[lineId('pink')] = { open: '2000-01-01' };
    expect(changeOn(factsOf(asCity(network)), '1990-01-01', 'identity')).toMatchObject({ kind: 'identity', track: ['a~b'] });
  });
});
