import { buildPlan } from '@raillineage/parser/plan.utils';
import { asCity, lineId, networkId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('NetworkIndex', () => {
  test('names a station by its former name until the day it changed', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    expect(index.stationNames(stationId('d'), toTimestamp('1924-12-31')).name).toBe('Old D');
    expect(index.stationNames(stationId('d'), toTimestamp('1925-01-01')).name).toBe('D');
    expect(index.stationNames(stationId('d')).name).toBe('D');
  });

  test('cuts a line out of its gaps, the pieces either side apart, a suspension still linking its periods', () => {
    const day = (date: string) => toTimestamp(date);
    const index = new NetworkIndex(asCity(tinyNetwork()), { gaps: new Map([[lineId('blue'), [{ from: day('1932-01-01'), until: day('1935-01-01') }]]]) });
    const [first, second, third, ...rest] = index.lineSegments.filter(lineSegment => lineSegment.line === 'blue');
    expect(rest).toEqual([]);
    expect(first).toMatchObject({ opens: day('1930-01-01'), closes: day('1932-01-01'), previous: null, next: null });
    expect(second).toMatchObject({ opens: day('1935-01-01'), closes: day('1940-01-01'), previous: null, next: third });
    expect(third).toMatchObject({ opens: day('1945-01-01'), closes: day('1950-01-01'), previous: second, next: null });
  });

  test('leaves a suspension unlinked where a gap cuts the period before it short', () => {
    const day = (date: string) => toTimestamp(date);
    const index = new NetworkIndex(asCity(tinyNetwork()), { gaps: new Map([[lineId('blue'), [{ from: day('1938-01-01'), until: day('1942-01-01') }]]]) });
    const periods = index.lineSegments.filter(lineSegment => lineSegment.line === 'blue');
    expect(periods.map(period => [period.opens, period.closes, period.previous !== null])).toEqual([
      [day('1930-01-01'), day('1938-01-01'), false],
      [day('1945-01-01'), day('1950-01-01'), false],
    ]);
  });

  test('makes each period of a suspended line its own line segment, linked to the next', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    const [before, after, ...rest] = index.lineSegments.filter(lineSegment => lineSegment.line === 'blue');
    expect(rest).toEqual([]);
    expect(before).toMatchObject({ opens: toTimestamp('1930-01-01'), closes: toTimestamp('1940-01-01'), previous: null, next: after });
    expect(after).toMatchObject({ opens: toTimestamp('1945-01-01'), closes: toTimestamp('1950-01-01'), previous: before, next: null });
  });

  test("knows each station's transfers, both ways", () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    expect(index.transfersAt(stationId('a'))).toEqual(['d']);
    expect(index.transfersAt(stationId('d'))).toEqual(['a']);
    expect(index.transfersAt(stationId('b'))).toEqual([]);
  });

  test('names a station, and a line, in English and in its other languages, a station as of a date', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    expect(index.stationNames(stationId('d'))).toEqual({ name: 'D', otherNames: ['Д'] });
    expect(index.stationNames(stationId('d'), toTimestamp('1924-12-31'))).toEqual({ name: 'Old D', otherNames: ['Старий Д'] });
    expect(index.stationNames(stationId('c'))).toEqual({ name: 'C', otherNames: [] });
    expect(index.lineName(lineId('red'))).toBe('Red line');
    expect(index.namedLine(lineId('red'))).toEqual({ id: 'red', name: 'Red line', otherNames: ['Червона лінія'], color: index.colorOf(lineId('red')) });
  });

  test('names a line by its full name where "<name> line" is not what people say', () => {
    const network = tinyNetwork();
    network.lines[lineId('red')] = { ...network.lines[lineId('red')]!, fullName: 'Red Light Railway' };
    expect(new NetworkIndex(asCity(network)).lineName(lineId('red'))).toBe('Red Light Railway');
  });

  test('knows when each line first ran as itself, and that a line only a plan builds has not', () => {
    const network = tinyNetwork();
    network.plans![planId('newLine')] = {
      name: 'New line',
      status: 'planned',
      lines: { [lineId('purple')]: { name: 'Purple', network: networkId('metro'), mode: 'metro', color: '#800080' } },
      sections: [{ line: lineId('purple'), stations: [stationId('a'), stationId('b')] }],
    };
    const plan = buildPlan(asCity(network), planId('newLine'));
    const index = new NetworkIndex(plan.city, { sections: plan.sections });
    expect(index.lineOpens(lineId('red'))).toBe(toTimestamp('1900-01-01'));
    expect(index.lineOpens(lineId('green'))).toBe(toTimestamp('1970-01-01'));
    // Drawn as red until 1990.
    expect(index.lineOpens(lineId('pink'))).toBe(toTimestamp('1990-01-01'));
    expect(index.lineOpens(lineId('purple'))).toBe(Infinity);
  });

  test('centres on the middle of its extent', () => {
    const index = new NetworkIndex(asCity(tinyNetwork()));
    // A to D: 0 to 3 km east, on one latitude.
    expect(index.centre[0]).toBeCloseTo(1.5 * 0.0144, 9);
    expect(index.centre[1]).toBeCloseTo(51.5, 9);
  });

  test('frames its track, a curve past its stations included, and has nothing to frame without track', () => {
    const network = tinyNetwork();
    network.segments[2]!.coordinates = [
      [2 * 0.0144, 51.5],
      [2.5 * 0.0144, 51.51],
      [3 * 0.0144, 51.5],
    ];
    expect(new NetworkIndex(asCity(network)).extent).toEqual([
      [0, 51.5],
      [3 * 0.0144, 51.51],
    ]);
    const index = new NetworkIndex(asCity(network));
    expect(index.extentOf(index.segments.slice(0, 1))).toEqual([
      [0, 51.5],
      [0.0144, 51.5],
    ]);
    const bare = new NetworkIndex({ ...asCity(network), segments: [] });
    expect(bare.extent).toBeNull();
    expect(bare.centre).toEqual([0, 0]);
  });

  test('measures a segment along all its points, and reverses it without turning the original round', () => {
    const network = tinyNetwork();
    network.segments[0]!.coordinates = [
      [0, 51.5],
      [0.0072, 51.5],
      [0.0144, 51.5],
    ];
    const [segment] = new NetworkIndex(asCity(network)).segments;
    expect(segment?.coordinates[0]).toEqual([0, 51.5]);
    expect(segment?.reversedCoordinates).toEqual([...segment!.coordinates].toReversed());
    expect(segment?.lengthKm).toBeCloseTo(segment!.distances[2]!, 9);
    expect(segment?.lengthKm).toBeGreaterThan(segment!.distances[1]! * 1.5);
  });

  test("lists the lines a user can toggle in the network's order, leaving out one only an alias draws as", () => {
    const network = tinyNetwork();
    network.lines[lineId('ghost')] = { name: 'Ghost', network: networkId('metro'), mode: 'metro', color: '#999999', pseudo: true };
    const index = new NetworkIndex(asCity(network));
    expect(index.lineIds).toEqual(['red', 'blue', 'pink', 'green']);
    expect(['green', 'pink', 'red', 'blue'].map(lineId).toSorted(index.compareLines)).toEqual(['red', 'blue', 'pink', 'green']);
  });

  test('colours a line in both themes, by its id', () => {
    const network = tinyNetwork();
    network.lines[lineId('red')] = { ...network.lines[lineId('red')]!, darkColor: '#ff6666' };
    const colored = new NetworkIndex(asCity(network));
    expect(colored.colorOf(lineId('red'))).toEqual({ light: '#ff0000', dark: '#ff6666' });
    expect(colored.colorOf(lineId('blue'))).toEqual({ light: '#0000ff', dark: '#0000ff' });
  });

  test("keeps each line's line segments, one per period, and none for a line it does not have", () => {
    const blue = new NetworkIndex(asCity(tinyNetwork())).lineSegmentsOf(lineId('blue'));
    expect(blue.map(lineSegment => lineSegment.segment.id)).toEqual(['b~c', 'b~c']);
    expect(new NetworkIndex(asCity(tinyNetwork())).lineSegmentsOf(lineId('nowhere'))).toEqual([]);
  });

  test('opens a line that exists only to be drawn as with the first line drawn as it', () => {
    const network = tinyNetwork();
    network.lines[lineId('shared')] = { name: 'Shared', network: network.lines[lineId('red')]!.network, mode: 'metro', color: '#123456', pseudo: true };
    network.lines[lineId('blue')] = { ...network.lines[lineId('blue')]!, aliases: [{ until: '1948-01-01', as: lineId('shared'), text: 'Blue on its own' }] };
    expect(new NetworkIndex(asCity(network)).lineOpens(lineId('shared'))).toBe(Date.UTC(1930, 0, 1));
  });
});
