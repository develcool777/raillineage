import type { ClosureInfo, LineInfo, NetworkChoice } from '@raillineage/network/facts.types';
import { lineId, networkId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { closureNote, lineGroups, titleInLine } from '~/features/explorer/lines/line.utils';

const RED = { light: '#ff0000', dark: '#ff0000' };

/**
 * A line on the map.
 *
 * @param id - Its id, and its name capitalised.
 * @param network - Its network's id, and its name capitalised.
 * @param opened - When it opened; `null` for a plan's.
 * @returns The line.
 */
const lineOf = (id: string, network: string, opened: number | null = 0): LineInfo => ({
  id: lineId(id),
  name: id.charAt(0).toUpperCase() + id.slice(1),
  otherNames: [],
  network: networkId(network),
  networkName: network.charAt(0).toUpperCase() + network.slice(1),
  color: RED,
  opened,
});

/**
 * A network with a line or two that may be shown or hidden.
 *
 * @param id - Its id, and its name capitalised.
 * @param lines - Each line's id, and whether it shows.
 * @returns The network.
 */
const choiceOf = (id: string, lines: [string, boolean][]): NetworkChoice => ({
  id: networkId(id),
  name: id.charAt(0).toUpperCase() + id.slice(1),
  lines: lines.map(([line, shown]) => ({ id: lineId(line), name: line.charAt(0).toUpperCase() + line.slice(1), otherNames: [], color: RED, shown })),
});

/** The networks the lines below are in, every line shown. */
const CHOICES = [
  choiceOf('metro', [
    ['red', true],
    ['blue', true],
  ]),
  choiceOf('trams', [['tram', true]]),
];

describe('LineUtils', () => {
  describe('titleInLine', () => {
    test('drops the line’s name, with " line" after it or not', () => {
      expect(titleInLine('Red line extended', 'Red')).toBe('Extended');
      expect(titleInLine('Red opens', 'Red')).toBe('Opens');
    });

    test('drops it before a colon', () => {
      expect(titleInLine('Red line: section closes', 'Red')).toBe('Section closes');
    });

    test('reads a name with signs in it as written', () => {
      expect(titleInLine('Hammersmith & City (east) line extended', 'Hammersmith & City (east)')).toBe('Extended');
    });

    test('leaves a title about something else as it is', () => {
      expect(titleInLine('Baker Street opens', 'Red')).toBe('Baker Street opens');
      expect(titleInLine('Redbridge opens', 'Red')).toBe('Redbridge opens');
    });
  });

  describe('lineGroups', () => {
    test('groups the lines by network in the network’s order, a plan’s own last under Planned, which no eye hides', () => {
      const groups = lineGroups([lineOf('red', 'metro'), lineOf('tram', 'trams'), lineOf('blue', 'metro'), lineOf('new', 'metro', null)], CHOICES, '');
      expect(groups.map(group => [group.name, group.entries.map(entry => entry.id), group.toggleable])).toEqual([
        ['Metro', ['red', 'blue'], ['red', 'blue']],
        ['Trams', ['tram'], ['tram']],
        ['Planned', ['new'], []],
      ]);
    });

    test('keeps a line hidden in its place, only named, and a network all hidden in its own', () => {
      const choices = [
        choiceOf('metro', [
          ['red', false],
          ['blue', true],
        ]),
        choiceOf('rail', [['grey', false]]),
        choiceOf('trams', [['tram', true]]),
      ];
      const groups = lineGroups([lineOf('blue', 'metro'), lineOf('tram', 'trams')], choices, '');
      expect(groups.map(group => [group.network, group.entries.map(entry => [entry.id, entry.shown?.id ?? null])])).toEqual([
        [
          'metro',
          [
            ['red', null],
            ['blue', 'blue'],
          ],
        ],
        ['rail', [['grey', null]]],
        ['trams', [['tram', 'tram']]],
      ]);
      expect(groups[1]).toEqual({
        network: 'rail',
        name: 'Rail',
        entries: [{ id: 'grey', name: 'Grey', otherNames: [], color: RED, shown: null }],
        toggleable: ['grey'],
      });
    });

    test('keeps the lines a search finds, on the map or hidden, and the groups with any', () => {
      const choices = [choiceOf('metro', [['red', true]]), choiceOf('rail', [['grey', false]])];
      expect(lineGroups([lineOf('red', 'metro')], choices, 'gre').map(group => group.network)).toEqual(['rail']);
      expect(lineGroups([lineOf('red', 'metro')], choices, 'red').map(group => group.network)).toEqual(['metro']);
    });
  });

  describe('closureNote', () => {
    /**
     * A closure on red, from 12 June to 20 August 2006.
     *
     * @param kind - Track or a station.
     * @param ends - Its ends' names.
     * @param wholeLine - None of red runs.
     * @returns The closure.
     */
    const closure = (kind: ClosureInfo['kind'], ends: string[], wholeLine = false): ClosureInfo => ({
      kind,
      line: { id: lineId('red'), name: 'Red', otherNames: [], color: RED },
      ends: ends.map(name => ({ id: stationId(name.toLowerCase()), name, otherNames: [] })),
      since: '2006-06-12',
      until: '2006-08-20',
      wholeLine,
    });

    test('says what is closed and from when to when: a stretch by its ends, the whole line, or a station passed', () => {
      expect(closureNote(closure('track', ['West', 'East']))).toBe('West – East closed for works · 12 June – 20 August 2006');
      expect(closureNote(closure('track', ['West', 'East'], true))).toBe('Closed for works along the whole line · 12 June – 20 August 2006');
      expect(closureNote(closure('station', ['Middle']))).toBe('Middle: trains pass without stopping · 12 June – 20 August 2006');
    });
  });
});
