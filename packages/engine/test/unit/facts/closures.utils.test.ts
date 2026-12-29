import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import { stretchEnds } from '../../../src/facts/closures.utils';
import { awayWithNoReturn, tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf, questionsOn } from '../../support/facts.utils';

/**
 * What is closed for a while on a date: each closure's line, ends, dates and whether it is the whole line.
 *
 * @param network - The network.
 * @param date - The date shown.
 * @returns The closures, short.
 */
const closedOn = (network: Network, date: string) => {
  const queries = questionsOn(factsOf(asCity(network)), toTimestamp(date));
  return queries
    .closures()
    .map(({ kind, line, ends, since, until, wholeLine }) => ({ kind, line: line.id, ends: ends.map(end => queries.names(end).name), since, until, wholeLine }));
};

/**
 * The tiny network with red away from B – C until mid-1914 and from C – D until 1915, both from the start of 1914.
 *
 * @returns The network.
 */
const redInStages = (): Network => {
  const network = tinyNetwork();
  const [, fromB, toD] = network.segments;
  fromB!.lines[lineId('red')]!.suspended = [{ from: '1914-01-01', until: '1914-06-01' }];
  toD!.lines[lineId('red')]!.suspended = [{ from: '1914-01-01', until: '1915-01-01' }];
  return network;
};

describe('closures.utils', () => {
  test('lists a stretch closed for a while with its dates while it lasts, and nothing before or after', () => {
    // Blue runs B – C alone: away from it 1940–1945, the line runs nowhere.
    const blue = { kind: 'track', line: 'blue', ends: ['B', 'C'], since: toTimestamp('1940-01-01'), until: toTimestamp('1945-01-01'), wholeLine: true };
    expect(['1939-12-31', '1940-01-01', '1944-12-31', '1945-01-01'].map(date => closedOn(tinyNetwork(), date))).toEqual([[], [blue], [blue], []]);
  });

  test('cuts a closure where the day its trains return differs, each stretch back on its own, its ends named as they were', () => {
    // D was Old D until 1925.
    expect(closedOn(redInStages(), '1914-03-01')).toEqual([
      { kind: 'track', line: 'red', ends: ['B', 'C'], since: toTimestamp('1914-01-01'), until: toTimestamp('1914-06-01'), wholeLine: false },
      { kind: 'track', line: 'red', ends: ['C', 'Old D'], since: toTimestamp('1914-01-01'), until: toTimestamp('1915-01-01'), wholeLine: false },
    ]);
    expect(closedOn(redInStages(), '1914-09-01')).toEqual([
      { kind: 'track', line: 'red', ends: ['C', 'Old D'], since: toTimestamp('1914-01-01'), until: toTimestamp('1915-01-01'), wholeLine: false },
    ]);
  });

  test('lists what is closed with no return dated, after what is dated', () => {
    const network = awayWithNoReturn();
    network.segments[2]!.lines[lineId('red')]!.suspended = [{ from: '2021-01-01', until: '2030-01-01' }];
    network.stations[stationId('a')] = { ...network.stations[stationId('a')]!, suspended: { [lineId('red')]: [{ from: '2019-01-01' }] } };
    expect(closedOn(network, '2025-01-01')).toEqual([
      { kind: 'track', line: 'red', ends: ['C', 'D'], since: toTimestamp('2021-01-01'), until: toTimestamp('2030-01-01'), wholeLine: false },
      { kind: 'station', line: 'red', ends: ['A'], since: toTimestamp('2019-01-01'), until: null, wholeLine: false },
      { kind: 'track', line: 'red', ends: ['B', 'C'], since: toTimestamp('2020-01-01'), until: null, wholeLine: false },
    ]);
  });

  test('lists a station a line runs through without calling, once for lines drawn as one', () => {
    const network = tinyNetwork();
    // Pink, drawn as red, closes there with it.
    const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
    network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
    expect(closedOn(network, '1920-01-01')).toEqual([
      { kind: 'station', line: 'red', ends: ['B'], since: toTimestamp('1915-03-15'), until: toTimestamp('1926-07-19'), wholeLine: false },
    ]);
    expect(closedOn(network, '1930-01-01')).toEqual([]);
  });

  test('ends a stretch where only one of its segments reaches, a loop by its first station', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    const red = index.lineSegments.filter(lineSegment => lineSegment.line === 'red');
    expect(stretchEnds(red)).toEqual(['a', 'd']);
    const loop = [...red, { ...red[0]!, segment: { ...red[0]!.segment, stationA: stationId('d'), stationB: stationId('a') } }];
    expect(stretchEnds(loop)).toEqual(['a']);
  });
});
