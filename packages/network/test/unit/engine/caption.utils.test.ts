import { toTimestamp } from '@raillineage/core/date.utils';
import type { Network } from '@raillineage/schema/network.types';
import { lineId, planId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { backSaid, captionOf, durationSaid, stationChangesOf, stationStatusSaid } from '../../../src/engine/caption.utils';
import type { StationStatus } from '../../../src/engine/engine.types';
import { engineOf } from '../../../src/engine/engine.utils';
import { NetworkIndex } from '../../../src/engine/index.service';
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
  const engine = engineOf(factsOf(network));
  return { step: engine.timeline.steps[engine.timeline.cursorAt(toTimestamp(date))]!, engine };
};

/**
 * The caption of the first change after a day.
 *
 * @param network - The network.
 * @param date - The day before it.
 * @returns Its caption.
 */
const captionAfter = (network: Network, date: string) => {
  const { step, engine } = stepAfter(network, date);
  return captionOf(step, { index: engine.index, timeline: engine.timeline });
};

describe('CaptionUtils', () => {
  describe('durationSaid', () => {
    test('says how long from the exact days: in days under two weeks, weeks under 13, months under two years, then years to the half', () => {
      const spans: [string, string][] = [
        ['2006-06-12', '2006-06-12'],
        ['2006-06-12', '2006-06-21'],
        ['2006-06-12', '2006-06-26'],
        ['2006-06-12', '2006-08-20'],
        ['1995-03-01', '1995-09-01'],
        ['2004-01-01', '2005-12-31'],
        ['2004-01-01', '2006-01-01'],
        ['2020-11-07', '2023-05-14'],
      ];
      expect(spans.map(([from, until]) => durationSaid(toTimestamp(from), toTimestamp(until)))).toEqual([
        '1 day',
        '9 days',
        '2 weeks',
        '9 weeks',
        '6 months',
        '23 months',
        '2 years',
        '2½ years',
      ]);
    });

    test('never rounds up into the next unit: 13 weeks from the first of a month are its whole months, a month short of a year more is still the half', () => {
      expect([durationSaid(toTimestamp('2006-06-01'), toTimestamp('2006-08-31')), durationSaid(toTimestamp('2006-06-01'), toTimestamp('2006-08-30'))]).toEqual([
        '2 months',
        '12 weeks',
      ]);
      expect(durationSaid(toTimestamp('2000-01-15'), toTimestamp('2002-07-14'))).toBe('2 years');
    });
  });

  describe('backSaid', () => {
    test('says when track closed for a spell is back by its month, however far off', () => {
      expect([backSaid(toTimestamp('2006-08-20')), backSaid(toTimestamp('2023-01-23')), backSaid(toTimestamp('2023-03-20'))]).toEqual([
        'until August 2006',
        'until January 2023',
        'until March 2023',
      ]);
    });
  });

  describe('stationStatusSaid', () => {
    test('says what a station is under its name: closed or passed until when, which lines are away, those back on one day together, or the year it closed', () => {
      const index = new NetworkIndex(tinyNetwork());
      const august = toTimestamp('2006-08-20');
      const may = toTimestamp('2022-05-01');
      const statuses: StationStatus[] = [
        { kind: 'closed', until: august },
        { kind: 'closed', until: Infinity },
        { kind: 'passing', until: may },
        { kind: 'partly', away: [{ line: lineId('red'), until: august }] },
        {
          kind: 'partly',
          away: [
            { line: lineId('blue'), until: may },
            { line: lineId('red'), until: august },
            { line: lineId('green'), until: may },
          ],
        },
        { kind: 'gone', since: toTimestamp('1973-12-30') },
      ];
      expect(statuses.map(status => stationStatusSaid(index, status))).toEqual([
        'closed until August 2006',
        'closed',
        'trains pass until May 2022',
        'Red closed until August 2006',
        'Red closed until August 2006 · Blue, Green closed until May 2022',
        'closed 1973',
      ]);
    });
  });

  describe('captionOf', () => {
    test('says a line extended, from the station it grows from to the last, and the stations it opens', () => {
      // D opened in 1910 under its name then, Old D; red runs through C, but calls there only from 1920.
      expect(captionAfter(tinyNetwork(), '1905-01-01')).toEqual({
        kind: 'open',
        time: toTimestamp('1910-01-01'),
        kicker: 'Extended',
        subject: { kind: 'stretch', from: stationId('b'), to: stationId('d') },
        detail: null,
        until: null,
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red line' }),
        badge: null,
        says: null,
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
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ kicker: 'Extended', subject: { kind: 'stretch', from: stationId('b'), to: stationId('e') } });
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
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ kicker: 'Extended', subject: { kind: 'stretch', from: stationId('b'), to: stationId('e') } });
    });

    test('says a line opens though another already runs there, and one back on track it left is back in service after how long', () => {
      // B and C are both on the map: the stretch grows one way, from C, nearer the centre.
      expect(captionAfter(tinyNetwork(), '1929-01-01')).toMatchObject({
        kicker: 'Opens',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        detail: null,
        lineNames: expect.objectContaining({ name: 'Blue line' }),
      });
      expect(captionAfter(tinyNetwork(), '1944-01-01')).toMatchObject({
        kind: 'resume',
        kicker: 'Back in service',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        detail: 'after 5 years',
        until: null,
      });
    });

    test('says a temporary closure by how long it lasts and the day it ends, the whole line where it leaves none open; and a closure for good', () => {
      expect(captionAfter(tinyNetwork(), '1939-01-01')).toEqual({
        kind: 'suspend',
        time: toTimestamp('1940-01-01'),
        kicker: 'Temporarily closed · whole line',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        detail: '5 years',
        until: toTimestamp('1945-01-01'),
        color: { light: '#0000ff', dark: '#0000ff' },
        line: lineId('blue'),
        lineNames: expect.objectContaining({ name: 'Blue line' }),
        badge: null,
        says: null,
        stations: [],
      });
      expect(captionAfter(tinyNetwork(), '1949-01-01')).toMatchObject({
        kind: 'close',
        kicker: 'Closed for good',
        subject: { kind: 'stretch', from: stationId('c'), to: stationId('b') },
        detail: null,
        until: null,
      });
    });

    test('says a temporary closure on part of a line without the whole line, whatever plays before its return', () => {
      const network = tinyNetwork();
      network.segments[2]!.lines[lineId('red')]!.suspended = [{ from: '1931-01-01', until: '1931-03-01' }];
      expect(captionAfter(network, '1930-12-01')).toMatchObject({
        kind: 'suspend',
        kicker: 'Temporarily closed',
        detail: '8 weeks',
        until: toTimestamp('1931-03-01'),
      });
    });

    test('says a temporary closure with no return dated has none announced, of track and of a station', () => {
      const said = { kicker: 'Temporarily closed · no return date', detail: 'return not announced', until: null };
      expect(captionAfter(awayWithNoReturn(), '2019-01-01')).toMatchObject({ kind: 'suspend', ...said });
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: [{ from: '2020-01-01' }] } };
      expect(captionAfter(network, '2019-01-01')).toMatchObject({ kind: 'stationSuspend', subject: { kind: 'station', station: stationId('b') }, ...said });
    });

    test('says nothing of how long what a plan brings back was closed, its return not dated', () => {
      const network = awayWithNoReturn();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('pink')]: [{ from: '2021-01-01' }] } };
      const facts = factsOf(network, planId('extension'));
      const back = facts.changes().filter(change => change.time === null && change.kicker === 'Back in service');
      expect(back.map(({ kind, detail }) => [kind, detail])).toEqual([
        ['resume', null],
        ['stationResume', null],
      ]);
      const reopening = engineOf(facts).timeline.steps.filter(step => step.kind === 'stationResume');
      expect(reopening.flatMap(stationChangesOf).map(({ said }) => said)).toEqual(['reopens']);
    });

    test('says a station opens on its line, naming the others it opens on', () => {
      expect(captionAfter(tinyNetwork(), '1915-01-01')).toEqual({
        kind: 'infill',
        time: toTimestamp('1920-06-01'),
        kicker: 'New station',
        subject: { kind: 'station', station: stationId('c') },
        detail: null,
        until: null,
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red line' }),
        badge: null,
        says: null,
        stations: [stationId('c')],
      });
      const network = tinyNetwork();
      network.stations[stationId('c')]!.infill = { [lineId('red')]: '1935-01-01', [lineId('blue')]: '1935-01-01' };
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ detail: 'on the Red line and Blue line' });
    });

    test('says a station closes for good on the line that stops calling there', () => {
      expect(captionAfter(tinyNetwork(), '1959-01-01')).toMatchObject({
        kind: 'stationClose',
        time: toTimestamp('1960-01-01'),
        kicker: 'Closed for good',
        subject: { kind: 'station', station: stationId('d') },
        detail: null,
        stations: [],
      });
    });

    test('says for how long a station is closed, until when, and that it is back in service after it', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect(captionAfter(network, '1915-01-01')).toMatchObject({
        kind: 'stationSuspend',
        kicker: 'Temporarily closed',
        subject: { kind: 'station', station: stationId('b') },
        detail: '11 years',
        until: toTimestamp('1926-07-19'),
        stations: [],
      });
      expect(captionAfter(network, '1926-01-01')).toMatchObject({
        kind: 'stationResume',
        kicker: 'Back in service',
        subject: { kind: 'station', station: stationId('b') },
        detail: 'after 11 years',
        stations: [stationId('b')],
      });
    });

    test('says a station renamed', () => {
      expect(captionAfter(tinyNetwork(), '1924-01-01')).toEqual({
        kind: 'rename',
        time: toTimestamp('1925-01-01'),
        kicker: 'Renamed',
        subject: { kind: 'renamed', station: stationId('d') },
        detail: null,
        until: null,
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        lineNames: expect.objectContaining({ name: 'Red line' }),
        badge: null,
        says: null,
        stations: [stationId('d')],
      });
    });

    test('says one station of the several a day renames: each has its own change', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
      network.stations[stationId('c')]!.formerNames = [{ name: 'Old C', until: '1925-01-01' }];
      expect(captionAfter(network, '1924-01-01')).toMatchObject({
        kind: 'rename',
        subject: { kind: 'renamed', station: stationId('b') },
        detail: null,
        stations: [stationId('b')],
      });
    });

    test("says a line takes its own identity in the data's words", () => {
      expect(captionAfter(tinyNetwork(), '1989-01-01')).toMatchObject({
        kind: 'identity',
        time: toTimestamp('1990-01-01'),
        kicker: 'Lines redrawn',
        subject: { kind: 'words', text: 'Pink becomes its own line' },
        detail: null,
        line: lineId('pink'),
        stations: [],
      });
    });

    test("writes a line's name in its badge where it is a code, never where it is a word", () => {
      const network = tinyNetwork();
      network.lines[lineId('red')]!.name = 'R2';
      expect([captionAfter(network, '1905-01-01'), captionAfter(network, '1929-01-01')].map(({ lineNames, badge }) => [lineNames.name, badge])).toEqual([
        ['R2 line', 'R2'],
        ['Blue line', null],
      ]);
    });
  });

  describe('stationChangesOf', () => {
    test('says for how long a station closes when it reopens at the next change', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1911-03-01', until: '1911-06-01' }] },
      };
      expect(stationChangesOf(stepAfter(network, '1911-01-01').step)).toEqual([
        { station: stationId('b'), kind: 'stationSuspend', said: 'closes for 3 months', formerAt: null },
      ]);
    });

    test('says what a station does of its own as its caption says it', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect([stepAfter(network, '1915-01-01'), stepAfter(network, '1926-01-01')].map(({ step }) => stationChangesOf(step))).toEqual([
        [{ station: stationId('b'), kind: 'stationSuspend', said: 'closes until 1926', formerAt: null }],
        [{ station: stationId('b'), kind: 'stationResume', said: 'reopens after 11 years', formerAt: null }],
      ]);
    });

    test('says the station renamed, with where the name it had is read', () => {
      const { step, engine } = stepAfter(tinyNetwork(), '1924-01-01');
      const [renamed] = stationChangesOf(step);
      expect(renamed).toMatchObject({ station: stationId('d'), kind: 'rename', said: 'renamed' });
      const { cursor, time } = renamed!.formerAt!;
      expect(engine.timeline.names.ofStation(stationId('d'), cursor, time).name).toBe('Old D');
    });

    test('gives a station opening on lines already running no card: its name is new on the map', () => {
      const { timeline } = engineOf(factsOf(tinyNetwork()));
      const infill = timeline.steps.find(step => step.kind === 'infill');
      expect(infill).toBeDefined();
      expect(stationChangesOf(infill!)).toEqual([]);
    });

    test("leaves a line's change to its caption: a stretch's stations have none of their own", () => {
      expect(stationChangesOf(stepAfter(tinyNetwork(), '1905-01-01').step)).toEqual([]);
    });
  });
});
