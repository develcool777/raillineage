import { DAY_MS, toTimestamp } from '@raillineage/core/date.utils';
import type { Network } from '@raillineage/schema/network.types';
import { lineId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { backSaid, captionOf, spellLength, stationChangesOf, stationStatusSaid } from '../../../src/engine/caption.utils';
import type { StationStatus } from '../../../src/engine/engine.types';
import { engineOf } from '../../../src/engine/engine.utils';
import { NetworkIndex } from '../../../src/engine/index.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';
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
  describe('spellLength', () => {
    test('says a spell in weeks under a month, in months under two years, else in years', () => {
      expect([3 * DAY_MS, 20 * DAY_MS, 31 * DAY_MS, 512 * DAY_MS, 1461 * DAY_MS].map(spellLength)).toEqual([
        '1 week',
        '3 weeks',
        '1 month',
        '17 months',
        '4 years',
      ]);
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
    test('says a line opens, extended from the station it grows from to the last, naming the stations it opens as they were called then', () => {
      // D opened in 1910 under its name then, Old D; red runs through C, but calls there only from 1920.
      expect(captionAfter(tinyNetwork(), '1905-01-01')).toMatchObject({
        kind: 'open',
        title: 'Red line extended',
        subtitle: 'B – Old D',
        stations: ['Old D'],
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
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ title: 'Blue line extended', subtitle: 'B – E' });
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
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ title: 'Blue line extended', subtitle: 'B – E' });
    });

    test('says a line opens though another already runs there, and one back on track it left reopens after how long', () => {
      // B and C are both on the map: the stretch grows one way, from C, nearer the centre.
      expect(captionAfter(tinyNetwork(), '1929-01-01')).toMatchObject({ title: 'Blue line opens', subtitle: 'C – B' });
      expect(captionAfter(tinyNetwork(), '1944-01-01')).toMatchObject({ kind: 'resume', title: 'Blue line reopens after 5 years', subtitle: 'C – B' });
    });

    test('says for how long a section closes when its return is the next change, and closes when it will not return', () => {
      expect(captionAfter(tinyNetwork(), '1939-01-01')).toEqual({
        kind: 'suspend',
        time: toTimestamp('1940-01-01'),
        title: 'Blue line: section closes for 5 years',
        subtitle: 'C – B',
        color: { light: '#0000ff', dark: '#0000ff' },
        line: lineId('blue'),
        stations: [],
      });
      expect(captionAfter(tinyNetwork(), '1949-01-01')).toMatchObject({ kind: 'close', title: 'Blue line: section closes', subtitle: 'C – B' });
    });

    test('says until when a section closes when more plays before it returns: its month within two years, else its year', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1940-06-01' }];
      expect(captionAfter(network, '1939-01-01')).toMatchObject({ kind: 'suspend', title: 'Blue line: section closes until 1945' });
      network.segments[1]!.lines[lineId('blue')]!.suspended = [{ from: '1940-01-01', until: '1941-03-01' }];
      expect(captionAfter(network, '1939-01-01')).toMatchObject({ kind: 'suspend', title: 'Blue line: section closes until March 1941' });
    });

    test('says a station opens on its line, and on every line it opens on', () => {
      expect(captionAfter(tinyNetwork(), '1915-01-01')).toEqual({
        kind: 'infill',
        time: toTimestamp('1920-06-01'),
        title: 'C opens',
        subtitle: 'on the Red line',
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        stations: ['C'],
      });
      const network = tinyNetwork();
      network.stations[stationId('c')]!.infill = { [lineId('red')]: '1935-01-01', [lineId('blue')]: '1935-01-01' };
      expect(captionAfter(network, '1934-01-01')).toMatchObject({ subtitle: 'on the Red line and Blue line' });
    });

    test('says a station closes on the line that stops calling there', () => {
      expect(captionAfter(tinyNetwork(), '1959-01-01')).toMatchObject({
        kind: 'stationClose',
        time: toTimestamp('1960-01-01'),
        title: 'D closes',
        subtitle: 'on the Red line',
        stations: [],
      });
    });

    test('says a station closes until its spell ends, and reopens after it', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect(captionAfter(network, '1915-01-01')).toMatchObject({ kind: 'stationSuspend', title: 'B closes until 1926', stations: [] });
      expect(captionAfter(network, '1926-01-01')).toMatchObject({ kind: 'stationResume', title: 'B reopens after 11 years', stations: ['B'] });
    });

    test('says what a station was called and is now', () => {
      expect(captionAfter(tinyNetwork(), '1924-01-01')).toEqual({
        kind: 'rename',
        time: toTimestamp('1925-01-01'),
        title: 'Old D renamed',
        subtitle: 'now D',
        color: { light: '#ff0000', dark: '#ff0000' },
        line: lineId('red'),
        stations: ['D'],
      });
    });

    test('says how many stations a day renames, and what each is called now', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
      network.stations[stationId('c')]!.formerNames = [{ name: 'Old C', until: '1925-01-01' }];
      expect(captionAfter(network, '1924-01-01')).toMatchObject({
        kind: 'rename',
        title: '3 stations renamed',
        subtitle: 'now B, C and D',
        stations: ['B', 'C', 'D'],
      });
    });

    test("says a line takes its own identity in the data's words", () => {
      expect(captionAfter(tinyNetwork(), '1989-01-01')).toEqual({
        kind: 'identity',
        time: toTimestamp('1990-01-01'),
        title: 'Pink becomes its own line',
        color: { light: '#ff88cc', dark: '#ff88cc' },
        line: lineId('pink'),
        stations: [],
      });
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
        { station: stationId('b'), kind: 'stationSuspend', said: 'closes for 3 months', formerName: null },
      ]);
    });

    test('says what a station does of its own as its caption says it', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      expect([stepAfter(network, '1915-01-01'), stepAfter(network, '1926-01-01')].map(({ step }) => stationChangesOf(step))).toEqual([
        [{ station: stationId('b'), kind: 'stationSuspend', said: 'closes until 1926', formerName: null }],
        [{ station: stationId('b'), kind: 'stationResume', said: 'reopens after 11 years', formerName: null }],
      ]);
    });

    test('says each station a day renames, with the name it had', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
      expect(stationChangesOf(stepAfter(network, '1924-01-01').step)).toEqual([
        { station: stationId('b'), kind: 'rename', said: 'renamed', formerName: 'Old B' },
        { station: stationId('d'), kind: 'rename', said: 'renamed', formerName: 'Old D' },
      ]);
    });

    test("leaves a line's change to its caption: a stretch's stations have none of their own", () => {
      expect(stationChangesOf(stepAfter(tinyNetwork(), '1905-01-01').step)).toEqual([]);
    });
  });
});
