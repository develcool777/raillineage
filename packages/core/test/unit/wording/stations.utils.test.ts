import type { StationChange, StationStatus } from '@raillineage/engine/facts.types';
import type { LineId } from '@raillineage/parser/network.types';
import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { closedSaid, reachedSaid, stationChangeSaid, stationStatusSaid } from '../../../src/wording/stations.utils';

/** The lines' own names, short, as a status says them. */
const LINE_NAMES = new Map([
  [lineId('red'), 'Red'],
  [lineId('blue'), 'Blue'],
  [lineId('green'), 'Green'],
]);

/**
 * A line's own name, short.
 *
 * @param line - The line.
 * @returns "Red".
 */
const lineName = (line: LineId): string => required(LINE_NAMES.get(line), `a name for ${line}`);

/**
 * A station closing for a spell, from one day to another.
 *
 * @param from - The day it closes.
 * @param until - The day it is back; `null` while nobody has said.
 * @param brief - Whether it is back at the very next change.
 * @returns Its change.
 */
const spellOf = (from: string, until: string | null, brief = false): StationChange => ({
  kind: 'stationSuspend',
  station: stationId('b'),
  time: toTimestamp(from),
  until: until === null ? null : toTimestamp(until),
  brief,
});

describe('StationsUtils', () => {
  describe('closedSaid', () => {
    test('says when track closed for a spell is back by its month, however far off, and closed alone while nobody has said', () => {
      expect([toTimestamp('2006-08-20'), toTimestamp('2023-01-23'), toTimestamp('2023-03-20'), Infinity].map(closedSaid)).toEqual([
        'closed until August 2006',
        'closed until January 2023',
        'closed until March 2023',
        'closed',
      ]);
    });
  });

  describe('stationStatusSaid', () => {
    test('says what a station is under its name: closed or passed until when, which lines are away, those back on one day together, or the year it closed', () => {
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
      expect(statuses.map(status => stationStatusSaid(status, lineName))).toEqual([
        'closed until August 2006',
        'closed',
        'trains pass until May 2022',
        'Red closed until August 2006',
        'Red closed until August 2006 · Blue, Green closed until May 2022',
        'closed 1973',
      ]);
    });
  });

  describe('stationChangeSaid', () => {
    test('says for how long a station closes when it is back at the next change, else until when: its month within two years, its year beyond', () => {
      const spells = [
        spellOf('1911-03-01', '1911-06-01', true),
        spellOf('1915-03-15', '1926-07-19'),
        spellOf('2005-03-01', '2006-08-20'),
        spellOf('2020-01-01', null),
      ];
      expect(spells.map(stationChangeSaid)).toEqual(['closes for 3 months', 'closes until 1926', 'closes until August 2006', 'closes']);
    });

    test('says a station back after how long, unless a plan brings it back, undated; one closing for good; and one renamed', () => {
      const changes: StationChange[] = [
        { kind: 'stationResume', station: stationId('b'), time: toTimestamp('1926-07-19'), since: toTimestamp('1915-03-15') },
        { kind: 'stationResume', station: stationId('b'), time: null, since: toTimestamp('2021-01-01') },
        { kind: 'stationClose', station: stationId('d') },
        { kind: 'rename', station: stationId('d'), formerAt: { cursor: 3, time: toTimestamp('1925-01-01') } },
      ];
      expect(changes.map(stationChangeSaid)).toEqual(['reopens after 11 years', 'reopens', 'closes', 'renamed']);
    });
  });

  describe('reachedSaid', () => {
    test('names a station a reach gets to, and how long it takes there, in hours past the hour', () => {
      expect([reachedSaid('B', 12.4), reachedSaid('D', 112)]).toEqual(['B · 12 min', 'D · 1 h 52 min']);
    });
  });
});
