import type { ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { arrivalSeconds, frontKmAt, growthSeconds, stopsAlong } from '../../../src/planning/growth.utils';

/** 2 km a second, a second to reach it from a stop, a second at each station: 1 km to speed up, 1 to brake. */
const PACE = { kmPerSecond: 2, rampSeconds: 1, stationSeconds: 1 };
/** The same pace, reached in half a second: half a km to speed up, half to brake. */
const BRISK = { ...PACE, rampSeconds: 0.5 };

/** A stretch of 10 km from a station on the map, opening a station 4 km along and one at its end. */
const TEN_KM: ChangeStretch = {
  segments: [],
  totalKm: 10,
  stations: [
    { station: stationId('a'), km: 0, stop: false, lines: [lineId('red')] },
    { station: stationId('b'), km: 4, stop: true, lines: [lineId('red')] },
    { station: stationId('c'), km: 10, stop: true, lines: [lineId('red')] },
  ],
  path: [],
  planned: false,
  transfers: [],
};

describe('GrowthUtils', () => {
  describe('growthSeconds', () => {
    test('takes each run at the pace, a ramp more for speeding up and braking, and a stop at each station', () => {
      // 6 km to a station: 3 s at the pace and 1 s of ramps, then 1 s there.
      expect(growthSeconds([6], 6, PACE)).toBe(5);
      // Twice as far, twice the time at the pace; the ramps and the stop the same.
      expect(growthSeconds([12], 12, PACE)).toBe(8);
      // Two stations: two runs, two stops.
      expect(growthSeconds([6, 12], 12, PACE)).toBe(10);
    });

    test('runs a stretch too short to reach the pace as a speeding up and a braking, and goes on past the last station', () => {
      // 2 km: speeding up for a second, braking for one, never at the pace for long; 1 km: half that distance, √2 s.
      expect(growthSeconds([2], 2, PACE)).toBeCloseTo(2 + PACE.stationSeconds);
      expect(growthSeconds([1], 1, PACE)).toBeCloseTo(Math.SQRT2 + PACE.stationSeconds);
      expect(growthSeconds([6], 12, PACE)).toBe(5 + 4);
    });

    test('speeds up and brakes over its ramps, however long they take', () => {
      // 2 km: half a km speeding up, one at the pace, half braking, 1.5 s; then a second at the station.
      expect(growthSeconds([2], 2, BRISK)).toBeCloseTo(1.5 + BRISK.stationSeconds);
      // Half a km, short of the pace: a quarter speeding up, a quarter braking, √½ s.
      expect(growthSeconds([0.5], 0.5, BRISK)).toBeCloseTo(Math.SQRT1_2 + BRISK.stationSeconds);
    });
  });

  describe('arrivalSeconds', () => {
    test('gets to each stop after the runs and the waits before it', () => {
      // 6 km in 4 s; a second there; 6 km more in 4 s.
      expect(arrivalSeconds([6, 12], 12, PACE)).toEqual([4, 9]);
      expect(arrivalSeconds([], 12, PACE)).toEqual([]);
    });
  });

  describe('frontKmAt', () => {
    test('speeds up out of a stop, runs at the pace, and brakes into the next station, where it waits', () => {
      const frontAt = (seconds: number) => frontKmAt(seconds, [6], 6, PACE);
      expect(frontAt(0)).toBe(0);
      expect(frontAt(0.5)).toBeCloseTo(0.25);
      expect(frontAt(1)).toBeCloseTo(1);
      // At the pace: 2 km a second.
      expect(frontAt(2) - frontAt(1.5)).toBeCloseTo(1);
      expect(frontAt(3.5)).toBeCloseTo(6 - 0.25);
      expect(frontAt(4)).toBeCloseTo(6);
      expect(frontAt(4.5)).toBe(6);
    });

    test('moves alike on every stretch, short or long: the same speed a second out of a stop, and between', () => {
      const short = (seconds: number) => frontKmAt(seconds, [3], 3, PACE);
      const long = (seconds: number) => frontKmAt(seconds, [30], 30, PACE);
      expect(short(0.5)).toBeCloseTo(long(0.5));
      expect(short(1.2) - short(1.1)).toBeCloseTo(long(1.2) - long(1.1));
    });

    test('speeds up as fast as its ramps say, and brakes as soon as it is half-way on a run too short for the pace', () => {
      // 4 km/s² up to the pace: a quarter of a second out, an eighth of a km.
      expect(frontKmAt(0.25, [2], 2, BRISK)).toBeCloseTo(0.125);
      expect(frontKmAt(0.75, [2], 2, BRISK)).toBeCloseTo(1);
      // Half a km, at its station after √½ s, braking from half-way.
      expect(frontKmAt(0.4, [0.5], 0.5, BRISK)).toBeCloseTo(0.5 - 2 * (Math.SQRT1_2 - 0.4) ** 2);
    });

    test("ends at the stretch's end, and waits first at a station where it starts", () => {
      expect(frontKmAt(100, [6], 12, PACE)).toBe(12);
      expect(frontKmAt(0.5, [0, 6], 6, PACE)).toBe(0);
      expect(frontKmAt(1.5, [0, 6], 6, PACE)).toBeCloseTo(0.25);
    });
  });

  describe('stopsAlong', () => {
    test('stops where the front gets to each station the stretch opens', () => {
      expect(stopsAlong(TEN_KM, false)).toEqual([4, 10]);
    });

    test("counts a closure's stops from the far end, where its front starts retracting", () => {
      expect(stopsAlong(TEN_KM, true)).toEqual([0, 6]);
    });
  });
});
