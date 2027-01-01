import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { changeOf, stationChangesOf } from '../../../src/engine/changes.utils';
import { CityEngine } from '../../../src/facts/city.service';
import { awayWithNoReturn, tinyNetwork } from '../../support/factories/tinyNetwork.utils';
import { factsOf } from '../../support/facts.utils';

/**
 * The first change after a day, and the network it is in.
 *
 * @param network - The network.
 * @param date - The day before it.
 * @returns The change, and its engine.
 */
const stepAfter = (network: Network, date: string) => {
  const engine = CityEngine.for(asCity(network)).engine([], null);
  return { step: engine.timeline.steps[engine.timeline.cursorAt(toTimestamp(date))]!, engine };
};

/**
 * The facts of the first change after a day.
 *
 * @param network - The network.
 * @param date - The day before it.
 * @returns Its facts.
 */
const changeAfter = (network: Network, date: string) => {
  const { step, engine } = stepAfter(network, date);
  return changeOf(step, { index: engine.index, timeline: engine.timeline });
};

/** What a change is not, unless it says so: an extension, a spell, a return, a station's on several lines. */
const PLAIN = { extension: false, wholeLine: false, until: null, since: null, alsoOn: [] };

describe('ChangesUtils', () => {
  describe('changeOf', () => {
    test('has a line extended, from the station it grows from to the last, and the stations it opens', () => {
      // D opened in 1910 under its name then, Old D; red runs through C, but calls there only from 1920.
      expect(changeAfter(tinyNetwork(), '1905-01-01')).toEqual({
        ...PLAIN,
        kind: 'open',
        time: toTimestamp('1910-01-01'),
        subject: { kind: 'stretch', from: stationId('b'), to: stationId('d') },
        extension: true,
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red', fullName: null }),
        badge: null,
        stations: [stationId('d')],
      });
    });

    test('names an extension leaving its line where it does not call from the station before', () => {
      // Blue runs B – C from 1930 but never calls at C: its 1935 extension on to E is named from B.
      const network = tinyNetwork();
      network.stations[stationId('e')] = { name: 'E', coordinate: [2 * 0.0144, 51.509] };
      network.segments.push({
        stationA: stationId('c'),
        stationB: stationId('e'),
        lines: { [lineId('blue')]: { open: '1935-01-01' } },
        coordinates: [network.stations[stationId('c')]!.coordinate, network.stations[stationId('e')]!.coordinate],
      });
      expect(changeAfter(network, '1934-01-01')).toMatchObject({ extension: true, subject: { kind: 'stretch', from: stationId('b'), to: stationId('e') } });
    });

    test('names an extension ending where its line does not call yet by its last stop', () => {
      // Blue on from C, where it never calls, by E to F, a station only from 1960: named B – E.
      const network = tinyNetwork();
      network.stations[stationId('e')] = { name: 'E', coordinate: [2 * 0.0144, 51.509] };
      network.stations[stationId('f')] = { name: 'F', coordinate: [2 * 0.0144, 51.518], infill: { [lineId('blue')]: '1960-01-01' } };
      network.segments.push(
        {
          stationA: stationId('c'),
          stationB: stationId('e'),
          lines: { [lineId('blue')]: { open: '1935-01-01' } },
          coordinates: [network.stations[stationId('c')]!.coordinate, network.stations[stationId('e')]!.coordinate],
        },
        {
          stationA: stationId('e'),
          stationB: stationId('f'),
          lines: { [lineId('blue')]: { open: '1935-01-01' } },
          coordinates: [network.stations[stationId('e')]!.coordinate, network.stations[stationId('f')]!.coordinate],
        },
      );
      expect(changeAfter(network, '1934-01-01')).toMatchObject({ extension: true, subject: { kind: 'stretch', from: stationId('b'), to: stationId('e') } });
    });

    test('has a line opening though another already runs there, and one back on track it left since the day it closed', () => {
      // B and C are both on the map: the stretch grows one way, from C, nearer the centre.
      expect(changeAfter(tinyNetwork(), '1929-01-01')).toMatchObject({
        kind: 'open',
        extension: false,
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        lineNames: expect.objectContaining({ name: 'Blue', fullName: null }),
      });
      expect(changeAfter(tinyNetwork(), '1944-01-01')).toMatchObject({
        kind: 'resume',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        since: toTimestamp('1940-01-01'),
        until: null,
      });
    });

    test('has a temporary closure end on the day it is back, the whole line where it leaves none open; and a closure for good', () => {
      expect(changeAfter(tinyNetwork(), '1939-01-01')).toEqual({
        ...PLAIN,
        kind: 'suspend',
        time: toTimestamp('1940-01-01'),
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        wholeLine: true,
        until: toTimestamp('1945-01-01'),
        color: { light: '#0000ff', dark: '#0000ff' },
        line: lineId('blue'),
        lineNames: expect.objectContaining({ name: 'Blue', fullName: null }),
        badge: null,
        stations: [],
      });
      expect(changeAfter(tinyNetwork(), '1949-01-01')).toMatchObject({
        ...PLAIN,
        kind: 'close',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
      });
    });

    test('has a temporary closure on part of a line leave the rest of it open, whatever plays before its return', () => {
      const network = tinyNetwork();
      network.segments[2]!.lines[lineId('red')]!.suspended = [{ from: '1931-01-01', until: '1931-03-01' }];
      expect(changeAfter(network, '1930-12-01')).toMatchObject({ kind: 'suspend', wholeLine: false, until: toTimestamp('1931-03-01') });
    });

    test('dates no return for a temporary closure nobody has dated, of track and of a station', () => {
      expect(changeAfter(awayWithNoReturn(), '2019-01-01')).toMatchObject({ kind: 'suspend', until: null });
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: [{ from: '2020-01-01' }] } };
      expect(changeAfter(network, '2019-01-01')).toMatchObject({ kind: 'stationSuspend', subject: { kind: 'station', station: stationId('b') }, until: null });
    });

    test('dates neither what a plan brings back, its return not dated, nor its station', () => {
      const network = awayWithNoReturn();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('pink')]: [{ from: '2021-01-01' }] } };
      const city = asCity(network);
      const back = factsOf(city, planId('extension'))
        .changes()
        .filter(change => change.time === null && (change.kind === 'resume' || change.kind === 'stationResume'));
      expect(back.map(({ kind, time }) => [kind, time])).toEqual([
        ['resume', null],
        ['stationResume', null],
      ]);
      const reopening = CityEngine.for(city)
        .engine([], planId('extension'))
        .timeline.steps.filter(step => step.kind === 'stationResume');
      expect(reopening.flatMap(stationChangesOf)).toEqual([{ kind: 'stationResume', station: stationId('b'), time: null, since: toTimestamp('2021-01-01') }]);
    });

    test('has a station open on its line, with the other lines it opens on', () => {
      expect(changeAfter(tinyNetwork(), '1915-01-01')).toEqual({
        ...PLAIN,
        kind: 'infill',
        time: toTimestamp('1920-06-01'),
        subject: { kind: 'station', station: stationId('c') },
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red', fullName: null }),
        badge: null,
        stations: [stationId('c')],
      });
      const network = tinyNetwork();
      network.stations[stationId('c')]!.infill = { [lineId('red')]: '1935-01-01', [lineId('blue')]: '1935-01-01' };
      expect(changeAfter(network, '1934-01-01')).toMatchObject({
        lineNames: expect.objectContaining({ name: 'Red', fullName: null }),
        alsoOn: [expect.objectContaining({ name: 'Blue', fullName: null })],
      });
    });

    test('has a station close for good on the line that stops calling there', () => {
      expect(changeAfter(tinyNetwork(), '1959-01-01')).toMatchObject({
        ...PLAIN,
        kind: 'stationClose',
        time: toTimestamp('1960-01-01'),
        subject: { kind: 'station', station: stationId('d') },
        stations: [],
      });
    });

    test('has a station closed until a day, and back in service since the day it closed', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect(changeAfter(network, '1915-01-01')).toMatchObject({
        kind: 'stationSuspend',
        subject: { kind: 'station', station: stationId('b') },
        until: toTimestamp('1926-07-19'),
        since: null,
        stations: [],
      });
      expect(changeAfter(network, '1926-01-01')).toMatchObject({
        kind: 'stationResume',
        subject: { kind: 'station', station: stationId('b') },
        until: null,
        since: toTimestamp('1915-03-15'),
        stations: [stationId('b')],
      });
    });

    test('has a station renamed', () => {
      expect(changeAfter(tinyNetwork(), '1924-01-01')).toEqual({
        ...PLAIN,
        kind: 'rename',
        time: toTimestamp('1925-01-01'),
        subject: { kind: 'renamed', station: stationId('d') },
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red', fullName: null }),
        badge: null,
        stations: [stationId('d')],
      });
    });

    test('has one station of the several a day renames: each has its own change', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
      network.stations[stationId('c')]!.formerNames = [{ name: 'Old C', until: '1925-01-01' }];
      expect(changeAfter(network, '1924-01-01')).toMatchObject({
        kind: 'rename',
        subject: { kind: 'renamed', station: stationId('b') },
        stations: [stationId('b')],
      });
    });

    test("has a line take its own identity in the data's words", () => {
      expect(changeAfter(tinyNetwork(), '1989-01-01')).toMatchObject({
        ...PLAIN,
        kind: 'identity',
        time: toTimestamp('1990-01-01'),
        subject: { kind: 'words', text: 'Pink becomes its own line' },
        line: lineId('pink'),
        stations: [],
      });
    });

    test("writes a line's name in its badge where it is a code, never where it is a word", () => {
      const network = tinyNetwork();
      network.lines[lineId('red')]!.name = 'R2';
      expect([changeAfter(network, '1905-01-01'), changeAfter(network, '1929-01-01')].map(({ lineNames, badge }) => [lineNames.name, badge])).toEqual([
        ['R2', 'R2'],
        ['Blue', null],
      ]);
    });
  });

  describe('stationChangesOf', () => {
    test('has a station close for a spell its return the next change, so brief', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1911-03-01', until: '1911-06-01' }] },
      };
      expect(stationChangesOf(stepAfter(network, '1911-01-01').step)).toEqual([
        { kind: 'stationSuspend', station: stationId('b'), time: toTimestamp('1911-03-01'), until: toTimestamp('1911-06-01'), brief: true },
      ]);
    });

    test('has a station close until a day, and reopen since the day it closed', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect([stepAfter(network, '1915-01-01'), stepAfter(network, '1926-01-01')].map(({ step }) => stationChangesOf(step))).toEqual([
        [{ kind: 'stationSuspend', station: stationId('b'), time: toTimestamp('1915-03-15'), until: toTimestamp('1926-07-19'), brief: false }],
        [{ kind: 'stationResume', station: stationId('b'), time: toTimestamp('1926-07-19'), since: toTimestamp('1915-03-15') }],
      ]);
    });

    test('has a station close for good, its lines running on', () => {
      expect(stationChangesOf(stepAfter(tinyNetwork(), '1959-01-01').step)).toEqual([{ kind: 'stationClose', station: stationId('d') }]);
    });

    test('has the station renamed, with where the name it had is read', () => {
      const { step, engine } = stepAfter(tinyNetwork(), '1924-01-01');
      const [renamed] = stationChangesOf(step);
      if (renamed?.kind !== 'rename') throw new Error('D is renamed in 1925');
      expect(renamed.station).toBe(stationId('d'));
      const { cursor, time } = renamed.formerAt;
      expect(engine.timeline.names.ofStation(stationId('d'), cursor, time).name).toBe('Old D');
    });

    test('gives a station opening on lines already running no card: its name is new on the map', () => {
      const { timeline } = CityEngine.for(asCity(tinyNetwork())).engine([], null);
      const infill = timeline.steps.find(step => step.kind === 'infill');
      expect(infill).toBeDefined();
      expect(stationChangesOf(infill!)).toEqual([]);
    });

    test("leaves a line's change to its caption: a stretch's stations have none of their own", () => {
      expect(stationChangesOf(stepAfter(tinyNetwork(), '1905-01-01').step)).toEqual([]);
    });
  });
});
