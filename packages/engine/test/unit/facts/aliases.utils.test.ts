import type { CityLine, CityStation } from '@raillineage/parser/city.types';
import { lineId, networkId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { gapsOf, lineWithout, runsOutside, stationOutside } from '../../../src/facts/aliases.utils';

/** A line drawn as `red` until 1950, then as `blue` until 1970. */
const GREEN: CityLine = {
  name: 'Green',
  fullName: null,
  names: {},
  network: networkId('metro'),
  mode: 'metro',
  color: '#00aa00',
  darkColor: '#00aa00',
  aliases: [
    { until: toTimestamp('1950-01-01'), as: lineId('red'), text: 'Green runs as Blue' },
    { until: toTimestamp('1970-01-01'), as: lineId('blue'), text: 'Green becomes its own line' },
  ],
  pseudo: false,
  way: null,
};

/** A gap from 1950 to 1970: the years `green` ran as `blue`. */
const MIDDLE = [{ from: toTimestamp('1950-01-01'), until: toTimestamp('1970-01-01') }];

/**
 * Station C, at the origin, with what it says of its lines.
 *
 * @param byLine - What it says of them.
 * @returns The station.
 */
const stationC = (byLine: Partial<Pick<CityStation, 'infill' | 'closed' | 'suspended' | 'passes'>>): CityStation => ({
  name: 'C',
  names: {},
  coordinate: [0, 0],
  infill: {},
  closed: {},
  suspended: {},
  passes: [],
  reverses: [],
  formerNames: [],
  ...byLine,
});

describe('AliasesUtils', () => {
  describe('gapsOf', () => {
    test('gives each line shown the years it was drawn as a line hidden, each alias from the one before it', () => {
      const lines = { green: GREEN, red: { ...GREEN, aliases: [] } };
      expect(gapsOf(lines, new Set([lineId('red')]))).toEqual(new Map([['green', [{ from: -Infinity, until: toTimestamp('1950-01-01') }]]]));
      expect(gapsOf(lines, new Set([lineId('blue')]))).toEqual(new Map([['green', MIDDLE]]));
      expect(gapsOf(lines, new Set([lineId('green'), lineId('blue')]))).toEqual(new Map());
    });
  });

  describe('lineWithout', () => {
    test('drops its aliases to lines hidden, and keeps it as it is with none', () => {
      expect(lineWithout(GREEN, new Set([lineId('blue')])).aliases).toEqual([GREEN.aliases[0]]);
      expect(lineWithout(GREEN, new Set([lineId('red'), lineId('blue')])).aliases).toEqual([]);
      expect(lineWithout(GREEN, new Set([lineId('grey')]))).toBe(GREEN);
    });
  });

  describe('runsOutside', () => {
    test('tells a run with some of it outside the gaps from one all inside them', () => {
      expect(runsOutside({ open: toTimestamp('1940-01-01'), close: toTimestamp('1960-01-01'), suspended: [] }, MIDDLE)).toBe(true);
      expect(runsOutside({ open: toTimestamp('1955-01-01'), close: toTimestamp('1960-01-01'), suspended: [] }, MIDDLE)).toBe(false);
      expect(runsOutside({ open: toTimestamp('1955-01-01'), close: null, suspended: [] }, MIDDLE)).toBe(true);
    });
  });

  describe('stationOutside', () => {
    test('opens it as the line is back, closes it as the line goes, cuts its spells, and leaves other lines as they are', () => {
      const station = stationC({
        infill: { [lineId('green')]: toTimestamp('1955-01-01'), [lineId('red')]: toTimestamp('1955-01-01') },
        closed: { [lineId('green')]: toTimestamp('1965-01-01') },
        suspended: {
          [lineId('green')]: [{ from: toTimestamp('1945-01-01'), until: toTimestamp('1975-01-01') }],
          [lineId('red')]: [{ from: toTimestamp('1960-01-01'), until: toTimestamp('1961-01-01') }],
        },
      });
      expect(stationOutside(station, new Map([[lineId('green'), MIDDLE]]))).toEqual(
        stationC({
          infill: { [lineId('green')]: toTimestamp('1970-01-01'), [lineId('red')]: toTimestamp('1955-01-01') },
          closed: { [lineId('green')]: toTimestamp('1950-01-01') },
          suspended: {
            [lineId('green')]: [
              { from: toTimestamp('1945-01-01'), until: toTimestamp('1950-01-01') },
              { from: toTimestamp('1970-01-01'), until: toTimestamp('1975-01-01') },
            ],
            [lineId('red')]: [{ from: toTimestamp('1960-01-01'), until: toTimestamp('1961-01-01') }],
          },
        }),
      );
      expect(stationOutside(station, new Map([[lineId('blue'), MIDDLE]]))).toBe(station);
    });

    test('cuts a spell with no return dated at each gap, its last piece with none either', () => {
      const station = stationC({ suspended: { [lineId('green')]: [{ from: toTimestamp('1945-01-01'), until: null }] } });
      expect(stationOutside(station, new Map([[lineId('green'), MIDDLE]])).suspended).toEqual({
        green: [
          { from: toTimestamp('1945-01-01'), until: toTimestamp('1950-01-01') },
          { from: toTimestamp('1970-01-01'), until: null },
        ],
      });
    });

    test('has a line gone from the start, closing there in its gap, pass it by', () => {
      const station = stationC({ closed: { [lineId('green')]: toTimestamp('1940-01-01') } });
      expect(stationOutside(station, new Map([[lineId('green'), [{ from: -Infinity, until: toTimestamp('1950-01-01') }]]]))).toEqual(
        stationC({ passes: [lineId('green')] }),
      );
    });
  });
});
