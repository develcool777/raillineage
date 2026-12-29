import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import type { City } from '../../../src/format/city.types';
import { cityOf } from '../../../src/normalise/city.utils';
import { plannedNetwork } from '../../support/factories/plannedNetwork.utils';
import { asNetwork, lineId, networkId, planId, stationId, type WrittenNetwork } from '../../support/ids.utils';

/**
 * The city the parser makes of a network.
 *
 * @param network - The network, as its file is written.
 * @returns The city.
 */
const cityFrom = (network: WrittenNetwork): City => cityOf(asNetwork(network));

/** A station with nothing to say of its lines or its names, as the city has it. */
const BARE_STATION = { names: {}, infill: {}, closed: {}, suspended: {}, passes: [], reverses: [], formerNames: [] };

describe('CityUtils', () => {
  describe('cityOf', () => {
    test("gives every date as its day's timestamp, UTC midnight", () => {
      const network = plannedNetwork();
      network.networks.rail = { name: 'Rail', hidden: true, start: '1850-01-01' };
      network.lines.blue = {
        name: 'Blue',
        network: 'metro',
        mode: 'metro',
        color: '#0000ff',
        aliases: [{ until: '1950-01-01', as: 'red', text: 'Blue runs on its own' }],
      };
      network.stations.c = {
        ...network.stations.c!,
        infill: { red: '1910-01-01' },
        closed: { red: '1990-01-01' },
        suspended: { red: [{ from: '1940-01-01', until: '1945-01-01' }] },
        formerNames: [{ name: 'Old C', until: '1925-01-01' }],
      };
      network.segments[0]!.lines.red = { open: '1900-01-01', close: '2000-01-01', suspended: [{ from: '1960-01-01' }] };
      const city = cityFrom(network);
      expect(city.meta).toEqual({ city: 'Test', country: 'Testland', start: toTimestamp('1899-01-01'), built: toTimestamp('2026-01-01'), attribution: '' });
      expect(city.networks[networkId('rail')]?.start).toBe(toTimestamp('1850-01-01'));
      expect(city.lines[lineId('blue')]?.aliases).toEqual([{ until: toTimestamp('1950-01-01'), as: 'red', text: 'Blue runs on its own' }]);
      expect(city.stations[stationId('c')]).toMatchObject({
        infill: { red: toTimestamp('1910-01-01') },
        closed: { red: toTimestamp('1990-01-01') },
        suspended: { red: [{ from: toTimestamp('1940-01-01'), until: toTimestamp('1945-01-01') }] },
        formerNames: [{ name: 'Old C', names: {}, until: toTimestamp('1925-01-01') }],
      });
      // A spell with no return dated has none here either.
      expect(city.segments[0]?.lines[lineId('red')]).toEqual({
        open: toTimestamp('1900-01-01'),
        close: toTimestamp('2000-01-01'),
        suspended: [{ from: toTimestamp('1960-01-01'), until: null }],
      });
    });

    test('gives every part the file leaves out its default, or none where it has no default, in the plans too', () => {
      const network = plannedNetwork();
      network.plans!.extension!.lines = { green: { name: 'Green', network: 'metro', mode: 'metro', color: '#00aa00' } };
      const city = cityFrom(network);
      const red = {
        name: 'Red',
        fullName: null,
        names: {},
        network: 'metro',
        mode: 'metro',
        color: '#ff0000',
        darkColor: '#ff0000',
        aliases: [],
        pseudo: false,
        way: null,
      };
      expect(city.lines[lineId('red')]).toEqual(red);
      expect(city.stations[stationId('a')]).toEqual({ name: 'A', coordinate: [0, 51.5], ...BARE_STATION });
      expect(city.segments[0]).toEqual({
        id: 'a~c',
        stationA: 'a',
        stationB: 'c',
        coordinates: [
          [0, 51.5],
          [0.02, 51.5],
        ],
        lines: { red: { open: toTimestamp('1900-01-01'), close: null, suspended: [] } },
        tracks: [],
      });
      expect(city).toMatchObject({ transfers: [], pronunciations: {} });
      expect(city.plans[planId('extension')]).toMatchObject({
        names: {},
        description: null,
        narration: [],
        closing: [],
        track: [],
        transfers: [{ stationA: 'c', stationB: 'd' }],
      });
      expect(city.plans[planId('extension')]?.lines[lineId('green')]).toEqual({ ...red, name: 'Green', color: '#00aa00', darkColor: '#00aa00' });
      expect(city.plans[planId('extension')]?.stations[stationId('b')]).toEqual({ name: 'B', coordinate: [0.01, 51.501], ...BARE_STATION });
      const { plans: _plans, ...withoutPlans } = plannedNetwork();
      expect(cityFrom(withoutPlans).plans).toEqual({});
    });

    test('names each segment by its two stations, the same either way round, or by the id the file gives it', () => {
      const network = plannedNetwork();
      const [stretch] = network.segments;
      network.stations.e = { name: 'E', coordinate: [0.03, 51.5] };
      network.segments.push({ ...stretch!, stationA: 'e', stationB: 'c' }, { ...stretch!, id: 'a-c-blue' });
      expect(cityFrom(network).segments.map(segment => segment.id)).toEqual(['a~c', 'c~e', 'a-c-blue']);
    });

    test('keeps what the file gives where it gives it', () => {
      const network = plannedNetwork();
      network.lines.red = { ...network.lines.red!, fullName: 'Red Light Railway', names: { uk: 'Червона' }, darkColor: '#ff8888', way: 'clockwise' };
      network.segments[0]!.tracks = [['red']];
      network.pronunciations = { Test: 'Tesst' };
      const city = cityFrom(network);
      expect(city.lines[lineId('red')]).toMatchObject({
        fullName: 'Red Light Railway',
        names: { uk: 'Червона' },
        color: '#ff0000',
        darkColor: '#ff8888',
        way: 'clockwise',
      });
      expect(city.segments[0]?.tracks).toEqual([['red']]);
      expect(city.pronunciations).toEqual({ Test: 'Tesst' });
    });

    test("lists under each network the lines a person may show or hide, in the lines' order, and names those hidden at first", () => {
      const network = plannedNetwork();
      network.networks.rail = { name: 'Rail', hidden: true };
      network.lines.grey = { name: 'Grey', network: 'rail', mode: 'suburban-rail', color: '#888888' };
      // Only drawn as: no line to show or hide.
      network.lines.ghost = { name: 'Ghost', network: 'rail', mode: 'suburban-rail', color: '#000000', pseudo: true };
      network.lines.blue = { name: 'Blue', network: 'metro', mode: 'metro', color: '#0000ff' };
      const city = cityFrom(network);
      expect(city.networks).toEqual({
        metro: { name: 'Metro', names: {}, hidden: false, start: null, lines: ['red', 'blue'] },
        rail: { name: 'Rail', names: {}, hidden: true, start: null, lines: ['grey'] },
      });
      expect(city.hiddenAtFirst).toEqual(['grey']);
      expect(cityFrom(plannedNetwork()).hiddenAtFirst).toEqual([]);
    });
  });
});
