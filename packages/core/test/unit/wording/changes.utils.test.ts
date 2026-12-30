import { NetworkFacts } from '@raillineage/engine/facts.service';
import { awayWithNoReturn, tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { captionKickerOf, captionMetaOf, changeHeadingOf, changeSubjectOf, namedChangeOf } from '../../../src/wording/changes.utils';
import type { NameLead } from '../../../src/wording/names.types';
import { changeAt } from '../../support/factories/change.utils';

/**
 * The first change after a day, said.
 *
 * @param network - The network.
 * @param date - The day before it.
 * @param lead - Which of a line's and a station's names leads.
 * @returns The change, said.
 */
const changeAfter = (network: Network, date: string, lead: NameLead = 'english') => {
  const facts = NetworkFacts.create(asCity(network));
  const day = toTimestamp(date);
  return namedChangeOf(
    facts,
    required(
      facts.changes().find(change => change.time !== null && change.time > day),
      `a change after ${date}`,
    ),
    lead,
  );
};

/**
 * A network with B closed for a spell on the red line, its return dated.
 *
 * @returns The network.
 */
const withSpellAtB = (): Network => {
  const network = tinyNetwork();
  network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] } };
  return network;
};

describe('ChangesUtils', () => {
  describe('namedChangeOf', () => {
    test('says a line extended, from the station it grows from to the last, and the stations it opens, as they were called then', () => {
      // D opened in 1910 as Old D.
      expect(changeAfter(tinyNetwork(), '1905-01-01')).toMatchObject({
        kicker: 'Extended',
        detail: null,
        lineName: 'Red line',
        title: 'B – Old D',
        stationNames: ['Old D'],
      });
    });

    test('says a line opens though another already runs there, and one back on track it left is back in service after how long', () => {
      expect(changeAfter(tinyNetwork(), '1929-01-01')).toMatchObject({ kicker: 'Opens', detail: null, lineName: 'Blue line', title: 'C – B' });
      expect(changeAfter(tinyNetwork(), '1944-01-01')).toMatchObject({ kind: 'resume', kicker: 'Back in service', detail: 'after 5 years', title: 'C – B' });
    });

    test('says a temporary closure by how long it lasts, the whole line where it leaves none open; and a closure for good', () => {
      expect(changeAfter(tinyNetwork(), '1939-01-01')).toMatchObject({ kind: 'suspend', kicker: 'Temporarily closed · whole line', detail: '5 years' });
      expect(changeAfter(tinyNetwork(), '1949-01-01')).toMatchObject({ kind: 'close', kicker: 'Closed for good', detail: null });
    });

    test('says a temporary closure on part of a line without the whole line, whatever plays before its return', () => {
      const network = tinyNetwork();
      network.segments[2]!.lines[lineId('red')]!.suspended = [{ from: '1931-01-01', until: '1931-03-01' }];
      expect(changeAfter(network, '1930-12-01')).toMatchObject({ kind: 'suspend', kicker: 'Temporarily closed', detail: '8 weeks' });
    });

    test('says a temporary closure with no return dated has none announced, of track and of a station', () => {
      const said = { kicker: 'Temporarily closed · no return date', detail: 'return not announced' };
      expect(changeAfter(awayWithNoReturn(), '2019-01-01')).toMatchObject({ kind: 'suspend', ...said });
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: [{ from: '2020-01-01' }] } };
      expect(changeAfter(network, '2019-01-01')).toMatchObject({ kind: 'stationSuspend', title: 'B', ...said });
    });

    test('says nothing of how long what a plan brings back was closed, its return not dated', () => {
      const network = awayWithNoReturn();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('pink')]: [{ from: '2021-01-01' }] } };
      const facts = NetworkFacts.create(asCity(network), { plan: planId('extension') });
      const back = facts
        .changes()
        .filter(change => change.time === null)
        .map(change => namedChangeOf(facts, change, 'english'))
        .filter(change => change.kicker === 'Back in service');
      expect(back.map(({ kind, detail }) => [kind, detail])).toEqual([
        ['resume', null],
        ['stationResume', null],
      ]);
    });

    test('says a station opens on its line, naming the others it opens on, in English as the sentence is', () => {
      expect(changeAfter(tinyNetwork(), '1915-01-01')).toMatchObject({ kind: 'infill', kicker: 'New station', detail: null, title: 'C', stationNames: ['C'] });
      const network = tinyNetwork();
      network.stations[stationId('c')]!.infill = { [lineId('red')]: '1935-01-01', [lineId('blue')]: '1935-01-01' };
      expect([changeAfter(network, '1934-01-01'), changeAfter(network, '1934-01-01', 'local')].map(({ detail }) => detail)).toEqual([
        'on the Red line and Blue line',
        'on the Red line and Blue line',
      ]);
    });

    test('says how long a station on several lines is closed on them, then which they are', () => {
      const network = tinyNetwork();
      const spell = [{ from: '1931-01-01', until: '1931-03-01' }];
      network.stations[stationId('c')] = { ...network.stations[stationId('c')]!, suspended: { [lineId('red')]: spell, [lineId('blue')]: spell } };
      expect(changeAfter(network, '1930-12-01')).toMatchObject({ kind: 'stationSuspend', title: 'C', detail: '8 weeks · on the Red line and Blue line' });
    });

    test('says a station closes for good on the line that stops calling there', () => {
      expect(changeAfter(tinyNetwork(), '1959-01-01')).toMatchObject({ kind: 'stationClose', kicker: 'Closed for good', detail: null, title: 'D' });
    });

    test('says for how long a station is closed, and that it is back in service after it', () => {
      expect(changeAfter(withSpellAtB(), '1915-01-01')).toMatchObject({ kind: 'stationSuspend', kicker: 'Temporarily closed', detail: '11 years', title: 'B' });
      expect(changeAfter(withSpellAtB(), '1926-01-01')).toMatchObject({
        kind: 'stationResume',
        kicker: 'Back in service',
        detail: 'after 11 years',
        title: 'B',
        stationNames: ['B'],
      });
    });

    test('names a station renamed by what it was called and what it is', () => {
      expect(changeAfter(tinyNetwork(), '1924-01-01')).toMatchObject({
        kind: 'rename',
        kicker: 'Renamed',
        detail: null,
        title: 'Old D → D',
        stationNames: ['D'],
      });
    });

    test("says each station by the name leading, its own in the city's language where that leads", () => {
      expect(changeAfter(tinyNetwork(), '1924-01-01', 'local')).toMatchObject({ lineName: 'Червона лінія', title: 'Старий Д → Д', stationNames: ['Д'] });
    });

    test("says lines redrawn in the data's words", () => {
      expect(changeAfter(tinyNetwork(), '1989-01-01')).toMatchObject({
        kind: 'identity',
        kicker: 'Lines redrawn',
        detail: null,
        title: 'Pink becomes its own line',
      });
    });
  });

  describe('changeHeadingOf', () => {
    test('names the line, then what happened', () => {
      expect(changeHeadingOf(changeAt(0, 1900, { kicker: 'Extended' }))).toBe('Red line · Extended');
    });
  });

  describe('changeSubjectOf', () => {
    test('says what it happened to, and what else it says', () => {
      expect([changeSubjectOf(changeAt(0, 1900, { title: 'C – B' })), changeSubjectOf(changeAt(0, 1900, { title: 'C – B', detail: 'after 5 years' }))]).toEqual(
        ['C – B', 'C – B · after 5 years'],
      );
    });
  });

  describe('captionKickerOf', () => {
    test('leaves the line to its badge where it has a code, and names it where its name is a word', () => {
      expect([captionKickerOf(changeAt(0, 1900, { badge: 'M2' })), captionKickerOf(changeAt(0, 1900))]).toEqual(['Opens', 'Red line · Opens']);
    });
  });

  describe('captionMetaOf', () => {
    test("says a change's day, a temporary closure's span with how long it lasts, and a plan's by its name", () => {
      const closure = changeAt(0, null, { kind: 'suspend', time: Date.UTC(2006, 5, 12), until: Date.UTC(2006, 7, 20), detail: '9 weeks' });
      const open = changeAt(3, null, { kind: 'suspend', time: Date.UTC(2006, 5, 12), detail: 'return not announced' });
      const back = changeAt(1, null, { kind: 'resume', time: Date.UTC(2006, 7, 20), detail: 'after 9 weeks' });
      expect([captionMetaOf(closure, 'Plan'), captionMetaOf(open, 'Plan'), captionMetaOf(back, 'Plan'), captionMetaOf(changeAt(2, null), 'Extension')]).toEqual(
        ['12 June – 20 August 2006 · 9 weeks', '12 June 2006 · return not announced', '20 August 2006 · after 9 weeks', 'Extension'],
      );
    });
  });
});
