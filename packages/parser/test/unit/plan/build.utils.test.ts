import { keysOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { turnDegrees } from '@raillineage/utils/geometry.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test } from 'vitest';
import { buildPlan } from '../../../src/plan/build.utils';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { asCity, lineId, networkId, planId, stationId } from '../../support/ids.utils';

describe('PlanBuildUtils', () => {
  describe('buildPlan', () => {
    test('says what each section opens, in order, with no dates', () => {
      expect(buildPlan(asCity(plannedNetwork()), planId('extension')).sections).toEqual([
        { line: 'red', infills: ['b'], segments: [] },
        { line: 'red', infills: [], segments: ['c~d'] },
      ]);
    });

    test('stands a new station between two neighbours on their track, split where it is nearest and brought to the station, its dates kept', () => {
      const { city } = buildPlan(asCity(plannedNetwork()), planId('extension'));
      expect(city.segments.map(segment => `${segment.stationA}-${segment.stationB}`)).toEqual(['a-b', 'b-c', 'c-d']);
      expect(city.segments[0]).toEqual({
        id: 'a~b',
        stationA: 'a',
        stationB: 'b',
        lines: { red: { open: toTimestamp('1900-01-01'), close: null, suspended: [] } },
        // B stands 111 m north of the track: the track bends to it.
        coordinates: [
          [0, 51.5],
          [0.01, 51.501],
        ],
        tracks: [],
      });
      expect(city.segments[1]!.coordinates).toEqual([
        [0.01, 51.501],
        [0.02, 51.5],
      ]);
    });

    test("lays new track the plan says nothing of on from its line's track, with none of its lines dated on it", () => {
      const { city } = buildPlan(asCity(plannedNetwork()), planId('extension'));
      const [toC, laid] = [city.segments[1]!, city.segments[2]!];
      expect({ ...laid, coordinates: undefined }).toEqual({ id: 'c~d', stationA: 'c', stationB: 'd', lines: {}, coordinates: undefined, tracks: [] });
      expect([laid.coordinates[0], laid.coordinates.at(-1)]).toEqual([
        [0.02, 51.5],
        [0.03, 51.5],
      ]);
      // On from the way the red line comes into C, from B: no corner there.
      expect(turnDegrees(toC.coordinates.at(-2)!, [0.02, 51.5], laid.coordinates[1]!)).toBeLessThan(1);
    });

    test('curves new track the plan says nothing of through its stations, as its trains run, never turning a corner at one', () => {
      const network = plannedNetwork();
      const extension = network.plans![planId('extension')]!;
      // On from D a right angle to the north, to E.
      extension.stations![stationId('e')] = { name: 'E', coordinate: [0.03, 51.509] };
      extension.sections[1] = { line: lineId('red'), stations: [stationId('c'), stationId('d'), stationId('e')] };
      const { city: built } = buildPlan(asCity(network), planId('extension'));
      const [toD, toE] = [built.segments.find(segment => segment.stationB === 'd')!, built.segments.find(segment => segment.stationA === 'd')!];
      // Into D and out of it on one heading, a curve either side: over the 80 m round D it bends a few degrees, not the right angle a corner would.
      expect(turnDegrees(toD.coordinates.at(-2)!, [0.03, 51.5], toE.coordinates[1]!)).toBeLessThan(15);
      expect(toD.coordinates.at(-1)).toEqual([0.03, 51.5]);
      expect(toE.coordinates.at(-1)).toEqual([0.03, 51.509]);
    });

    test("lays new track where the plan's track runs, given either way round", () => {
      const network = plannedNetwork();
      const bowed: [number, number][] = [
        [0.03, 51.5],
        [0.025, 51.5003],
        [0.02, 51.5],
      ];
      network.plans![planId('extension')]!.track = [{ stationA: stationId('d'), stationB: stationId('c'), coordinates: bowed }];
      expect(buildPlan(asCity(network), planId('extension')).city.segments[2]).toEqual({
        id: 'c~d',
        stationA: 'c',
        stationB: 'd',
        lines: {},
        coordinates: bowed.toReversed(),
        tracks: [],
      });
    });

    test("keeps a section's segments when a later section splits them", () => {
      const network = plannedNetwork();
      network.plans![planId('extension')]!.stations![stationId('e')] = { name: 'E', coordinate: [0.025, 51.5] };
      network.plans![planId('extension')]!.stations![stationId('f')] = { name: 'F', coordinate: [0.04, 51.5] };
      network.plans![planId('extension')]!.sections[1] = { line: lineId('red'), stations: [stationId('c'), stationId('d'), stationId('f')] };
      network.plans![planId('extension')]!.sections.push({ line: lineId('red'), stations: [stationId('c'), stationId('e'), stationId('d')] });
      const built = buildPlan(asCity(network), planId('extension'));
      expect(built.sections[1]!.segments).toEqual(['c~e', 'd~e', 'd~f']);
      expect(built.sections[2]).toMatchObject({ infills: ['e'], segments: [] });
    });

    test("adds the plan's lines, stations and transfers to the network's, and drops the plans", () => {
      const { city } = buildPlan(asCity(plannedNetwork()), planId('extension'));
      expect(keysOf(city.stations).toSorted(byCodeUnits)).toEqual(['a', 'b', 'c', 'd']);
      expect(city.transfers).toEqual([{ stationA: 'c', stationB: 'd' }]);
      expect(city.plans).toEqual({});
      const withTransfers = plannedNetwork();
      withTransfers.transfers = [{ stationA: stationId('a'), stationB: stationId('c') }];
      expect(buildPlan(asCity(withTransfers), planId('extension')).city.transfers).toEqual([
        { stationA: 'a', stationB: 'c' },
        { stationA: 'c', stationB: 'd' },
      ]);
      delete withTransfers.plans![planId('extension')]!.transfers;
      expect(buildPlan(asCity(withTransfers), planId('extension')).city.transfers).toEqual([{ stationA: 'a', stationB: 'c' }]);
    });

    test('takes, where two stretches join the same two stations, the one the line runs over: splits it, or runs on over it', () => {
      const network = plannedNetwork();
      network.lines[lineId('blue')] = { name: 'Blue', network: networkId('metro'), mode: 'metro', color: '#0000ff' };
      const [red] = network.segments;
      // Blue's own tunnel second: by the file's order, red's comes first.
      network.segments = [
        { ...red!, id: 'a-c-red' },
        { ...red!, id: 'a-c-blue', lines: { blue: { open: '1900-01-01' } } },
      ];
      const plan = network.plans![planId('extension')]!;
      plan.sections = [{ line: lineId('blue'), stations: [stationId('a'), stationId('b'), stationId('c')] }];
      const split = buildPlan(asCity(network), planId('extension'));
      expect(split.city.segments.map(segment => segment.id)).toEqual(['a-c-red', 'a~b', 'b~c']);
      expect(split.sections).toEqual([{ line: 'blue', infills: ['b'], segments: [] }]);
      plan.sections = [{ line: lineId('blue'), stations: [stationId('a'), stationId('c'), stationId('d')] }];
      expect(buildPlan(asCity(network), planId('extension')).sections).toEqual([{ line: 'blue', infills: [], segments: ['c~d'] }]);
    });

    test('takes the track a line already runs over as it is, whichever way round a section names it', () => {
      const network = plannedNetwork();
      network.plans![planId('extension')]!.sections = [{ line: lineId('red'), stations: [stationId('c'), stationId('a')] }];
      const built = buildPlan(asCity(network), planId('extension'));
      expect(built.sections).toEqual([{ line: 'red', infills: [], segments: [] }]);
      expect(built.city.segments).toHaveLength(1);
    });

    test("lays new track for a plan's own line past track it does not run on, splitting nothing, with no transfers where there are none", () => {
      const network = plannedNetwork();
      network.plans![planId('extension')] = {
        name: 'Green',
        status: 'proposed',
        lines: { [lineId('green')]: { name: 'Green', network: networkId('metro'), mode: 'metro', color: '#00aa00' } },
        stations: { [stationId('b')]: { name: 'B', coordinate: [0.01, 51.501] } },
        sections: [{ line: lineId('green'), stations: [stationId('a'), stationId('b'), stationId('c')] }],
      };
      const built = buildPlan(asCity(network), planId('extension'));
      expect(built.sections).toEqual([{ line: 'green', infills: [], segments: ['a~b', 'b~c'] }]);
      expect(built.city.segments.map(segment => segment.id)).toEqual(['a~c', 'a~b', 'b~c']);
      expect(built.city.transfers).toEqual([]);
    });

    test('splits nothing where a section reaches its station on track already there, and keeps the other segments of a split', () => {
      const network = plannedNetwork();
      network.plans![planId('extension')]!.lines = { [lineId('green')]: { name: 'Green', network: networkId('metro'), mode: 'metro', color: '#00aa00' } };
      network.plans![planId('extension')]!.sections = [
        { line: lineId('green'), stations: [stationId('d'), stationId('a'), stationId('b')] },
        { line: lineId('red'), stations: [stationId('a'), stationId('b'), stationId('c')] },
      ];
      const built = buildPlan(asCity(network), planId('extension'));
      // Red reaches B on green's new track: a–c is not split, and red is laid from B to C.
      expect(built.sections.map(section => section.segments)).toEqual([
        ['a~d', 'a~b'],
        ['a~b', 'b~c'],
      ]);
      expect(built.sections[1]!.infills).toEqual([]);
    });

    test('reports the track it lays: nothing for a station splitting track already there, which only bends it to the station', () => {
      const network = plannedNetwork();
      const { laidKm } = buildPlan(asCity(network), planId('extension'));
      // C – D alone: 0.01° of longitude at 51.5° north.
      expect(laidKm).toBeCloseTo(0.69, 2);
      network.plans![planId('extension')]!.sections = [{ line: lineId('red'), stations: [stationId('a'), stationId('b'), stationId('c')] }];
      expect(buildPlan(asCity(network), planId('extension')).laidKm).toBe(0);
    });

    test('counts new track a later section splits once, however it is cut', () => {
      const network = plannedNetwork();
      const plan = network.plans![planId('extension')]!;
      plan.stations![stationId('e')] = { name: 'E', coordinate: [0.025, 51.5] };
      plan.sections = [
        { line: lineId('red'), stations: [stationId('c'), stationId('d')] },
        { line: lineId('red'), stations: [stationId('c'), stationId('e'), stationId('d')] },
      ];
      expect(buildPlan(asCity(network), planId('extension')).laidKm).toBeCloseTo(0.69, 2);
    });

    test('builds nothing for a plan the network does not have, and leaves the network as it was', () => {
      const city = asCity(plannedNetwork());
      expect(buildPlan(city, planId('nowhere'))).toEqual({ city: { ...city, plans: {} }, sections: [], laidKm: 0 });
      buildPlan(city, planId('extension'));
      expect(city.segments).toHaveLength(1);
    });
  });
});
