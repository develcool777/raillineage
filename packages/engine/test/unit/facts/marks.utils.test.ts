import { asCity, stationId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import type { LineSegment } from '../../../src/engine/engine.types';
import { NetworkIndex } from '../../../src/engine/index.service';
import { leavingAt, pillAt } from '../../../src/facts/marks.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

/** About 1 km of longitude on the tiny network's line. */
const ONE_KM = 0.0144;

/**
 * Red's track on the tiny network, A – B – C – D, by its west end's distance from A, km.
 *
 * @returns Its line segments.
 */
const redTrack = (): Map<number, LineSegment> => {
  const index = new NetworkIndex(asCity(tinyNetwork()));
  const red = index.lineSegments.filter(lineSegment => lineSegment.line === 'red' && lineSegment.section === null);
  return new Map(red.map(lineSegment => [Math.round(required(lineSegment.segment.coordinates[0], 'its west end')[0] / ONE_KM), lineSegment]));
};

/**
 * Red's track starting a km east of A.
 *
 * @param km - Its west end's distance from A.
 * @returns The line segment.
 */
const redFrom = (km: number): LineSegment => required(redTrack().get(km), `red's track from ${km} km`);

/**
 * How far east of A a stretch's pill goes, km.
 *
 * @param lineSegments - The stretch.
 * @returns The distance.
 */
const pillKm = (lineSegments: LineSegment[]): number => pillAt(lineSegments)[0] / ONE_KM;

describe('marks.utils', () => {
  describe('pillAt', () => {
    test("puts a stretch's pill between two stations at its middle, so it covers none: half way along the segment its middle falls on", () => {
      expect(pillKm([redFrom(2), redFrom(0), redFrom(1)])).toBeCloseTo(1.5);
      expect([0.5, 1.5]).toContainEqual(expect.closeTo(pillKm([redFrom(0), redFrom(1)]), 5));
    });

    test('puts one pill for a stretch in parts on one of them', () => {
      expect([0.5, 2.5]).toContainEqual(expect.closeTo(pillKm([redFrom(0), redFrom(2)]), 5));
    });
  });

  describe('leavingAt', () => {
    const fromB = (lineSegment: LineSegment) => leavingAt(lineSegment.segment, stationId('b'));

    test('finds where a segment leaves a station, on the ground, whichever end of it the station is', () => {
      const east = fromB(redFrom(1));
      expect([east.at[0] / ONE_KM, ...east.way]).toEqual([expect.closeTo(1), expect.closeTo(1), expect.closeTo(0)]);
      expect(fromB(redFrom(0)).way).toEqual([expect.closeTo(-1), expect.closeTo(0)]);
    });

    test('takes north for the way of a segment with no length', () => {
      const { segment } = redFrom(1);
      const point = required(segment.coordinates[0], 'its west end');
      const still = { ...segment, coordinates: [point, point], reversedCoordinates: [point, point], distances: [0, 0], reversedDistances: [0, 0], lengthKm: 0 };
      expect(leavingAt(still, stationId('b')).way).toEqual([0, 1]);
    });
  });
});
