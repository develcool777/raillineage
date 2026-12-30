import { lineId, segmentId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { REACH_BANDS } from '../../../src/facts/facts.constants';
import { bandOf, byOpening, linesAsDrawn, reachedSegments } from '../../../src/facts/facts.utils';

describe('FactsUtils', () => {
  describe('linesAsDrawn', () => {
    const drawn = lineId('red');

    test('makes lines drawn as one a single line, from the first of them to open', () => {
      expect(
        linesAsDrawn([
          { drawn, opened: toTimestamp('1910-01-01'), closed: undefined },
          { drawn, opened: toTimestamp('1900-01-01'), closed: toTimestamp('1950-01-01') },
        ]),
      ).toEqual([{ drawn, opened: toTimestamp('1900-01-01'), closed: undefined }]);
    });

    test('closes them when the last has closed', () => {
      expect(
        linesAsDrawn([
          { drawn, opened: toTimestamp('1910-01-01'), closed: toTimestamp('1960-01-01') },
          { drawn, opened: toTimestamp('1900-01-01'), closed: toTimestamp('1950-01-01') },
        ]),
      ).toEqual([{ drawn, opened: toTimestamp('1900-01-01'), closed: toTimestamp('1960-01-01') }]);
    });

    test('keeps a plan with no date undated only if none of them has one', () => {
      expect(linesAsDrawn([{ drawn, opened: null, closed: undefined }])).toEqual([{ drawn, opened: null, closed: undefined }]);
      expect(
        linesAsDrawn([
          { drawn, opened: null, closed: undefined },
          { drawn, opened: toTimestamp('1900-01-01'), closed: undefined },
        ]),
      ).toEqual([{ drawn, opened: toTimestamp('1900-01-01'), closed: undefined }]);
    });
  });

  describe('byOpening', () => {
    test("orders a station's lines by when they opened there, a plan's undated ones last", () => {
      const line = (opened: number | null) => ({
        id: lineId('red'),
        name: 'Red',
        fullName: null,
        otherNames: [],
        color: { light: '', dark: '' },
        opened,
        calls: true,
      });
      expect(byOpening(line(toTimestamp('1900-01-01')), line(toTimestamp('1910-01-01')))).toBeLessThan(0);
      expect(byOpening(line(null), line(toTimestamp('1910-01-01')))).toBeGreaterThan(0);
    });
  });

  describe('bandOf', () => {
    test('puts a time in the first band it fits, its end included', () => {
      expect(bandOf(0)).toBe(0);
      expect(bandOf(15)).toBe(0);
      expect(bandOf(15.5)).toBe(1);
      expect(bandOf(59)).toBe(3);
    });

    test('puts anything longer in the last band', () => {
      expect(bandOf(240)).toBe(REACH_BANDS.length - 1);
    });
  });

  describe('reachedSegments', () => {
    const segments = [
      { id: segmentId('a', 'b'), stationA: stationId('a'), stationB: stationId('b') },
      { id: segmentId('b', 'c'), stationA: stationId('b'), stationB: stationId('c') },
      { id: segmentId('x', 'y'), stationA: stationId('x'), stationB: stationId('y') },
    ];

    test('times a segment by the mean of its ends, or its one end reached', () => {
      const minutes = new Map([
        [stationId('a'), 0],
        [stationId('b'), 10],
      ]);
      expect(reachedSegments(minutes, segments)).toEqual([
        { segment: 'a~b', minutes: 5 },
        { segment: 'b~c', minutes: 10 },
      ]);
    });

    test('leaves out a segment with neither end reached', () => {
      expect(reachedSegments(new Map(), segments)).toEqual([]);
    });
  });
});
