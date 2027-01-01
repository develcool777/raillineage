import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { segmentId, stationId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { CLOSE_UP_ZOOM, RIDE_STEP_SECONDS, TURN_RATE, VIEW_3D_PITCH } from '../../../src/planning/camera.constants';
import type { RideCourse } from '../../../src/planning/camera.types';
import { courseOf } from '../../../src/planning/camera.utils';
import { turnBetween } from '../../../src/planning/flight.utils';
import { frontKmAt } from '../../../src/planning/growth.utils';
import { bearingBetween, chaseAlong, chaseKmAt, chaseOf, pointAlong, rideBearingsOf, ridePoseAt, withTrack } from '../../../src/planning/ride.utils';
import { stepAfter, stretchIn } from '../../support/stepFrames.utils';
import { riddenTiming } from '../../support/timing.utils';

/** 2 km a second, a second to reach it from a stop, a second at each station: 1 km to speed up, 1 to brake. */
const PACE = { kmPerSecond: 2, rampSeconds: 1, stationSeconds: 1 };

/**
 * Red's 1910 stretch, B – C – D, turned at C: D is 1 km north of C, not east.
 *
 * @returns The way a camera follows along it, with its track, the stretch as it is ridden, and the facts of the network it plays on.
 */
const cornered = () => {
  const network = tinyNetwork();
  const corner = network.stations[stationId('c')]!.coordinate;
  const north: [number, number] = [corner[0], corner[1] + 0.009];
  network.stations[stationId('d')]!.coordinate = north;
  network.segments[2]!.coordinates = [corner, north];
  const { playback, animation } = stepAfter(network, '1905-01-01');
  const course = required(courseOf(animation.change, animation.timing, playback.facts) ?? undefined, 'the stretch ridden');
  return { path: withTrack(stretchIn(animation.change).path, playback.facts), course, facts: playback.facts };
};

/**
 * Red's 1910 stretch, B – C – D, straight east.
 *
 * @returns The way a camera follows along it, with its track, and the stretch's length.
 */
const straight = () => {
  const { animation, playback } = stepAfter(tinyNetwork(), '1905-01-01');
  const stretch = stretchIn(animation.change);
  return { path: withTrack(stretch.path, playback.facts), totalKm: stretch.totalKm };
};

/** A stretch with no way through it: nowhere to face. */
const NOWHERE: RideCourse = { path: [], backwards: false, drawSeconds: 1, frontAt: () => 0 };

describe('RideUtils', () => {
  describe('chaseKmAt', () => {
    // A station every 3 km: 2.5 s to each, then a second standing there, 14 s in all.
    const timing = riddenTiming([3, 6, 9, 12], 12, PACE);
    const { drawSeconds } = timing;
    const frontAt = (seconds: number) => frontKmAt(seconds, timing, 12);
    const chaseAt = (seconds: number) => chaseKmAt(seconds, drawSeconds, frontAt);

    test('glides past each station the front stands at, moving on every frame between where the stretch starts and ends', () => {
      // The front stands at the first station from 2.5 s to 3.5 s; the camera goes on.
      expect(frontAt(3.05) - frontAt(2.95)).toBe(0);
      expect(chaseAt(3.05) - chaseAt(2.95)).toBeGreaterThan(0);
      const frames = Array.from({ length: 60 * 11 }, (_, frame) => 1.5 + frame / 60);
      expect(frames.every(seconds => chaseAt(seconds + 1 / 60) > chaseAt(seconds))).toBe(true);
    });

    test('is on the front itself where the stretch starts and ends, and stays near it between', () => {
      expect(chaseAt(0)).toBe(0);
      expect(chaseAt(drawSeconds)).toBe(12);
      expect(chaseAt(drawSeconds + 5)).toBe(12);
      for (let seconds = 0; seconds < drawSeconds; seconds += 0.25) expect(Math.abs(chaseAt(seconds) - frontAt(seconds))).toBeLessThan(1);
    });
  });

  describe('withTrack', () => {
    test('gives each segment of a stretch its track, in the order it has them', () => {
      const { path, facts } = cornered();
      expect(path.map(part => [part.segment, part.track])).toEqual([
        ['b~c', facts.trackOf(segmentId('b', 'c'))],
        ['c~d', facts.trackOf(segmentId('c', 'd'))],
      ]);
    });
  });

  describe('pointAlong', () => {
    test('finds a point along the way, and its ends beyond them', () => {
      const { path, facts } = cornered();
      expect(pointAlong(path, 0)).toEqual(facts.coordinateOf(stationId('b')));
      expect(pointAlong(path, -1)).toEqual(facts.coordinateOf(stationId('b')));
      expect(pointAlong(path, 100)).toEqual(facts.coordinateOf(stationId('d')));
      expect(pointAlong(path, path[0]!.track.lengthKm)[0]).toBeCloseTo(facts.coordinateOf(stationId('c'))[0], 9);
    });

    test('measures a way from where it starts, however far along its stretch that is', () => {
      const { path, totalKm } = straight();
      const later = path.map(part => ({ ...part, startKm: part.startKm + 2 }));
      expect(pointAlong(later, 0.5)).toEqual(pointAlong(path, 0.5));
      expect(chaseAlong(later, 2.5).center).toEqual(chaseAlong(path, 0.5).center);
      // Near its far end, the line's middle round the front kept to it.
      const [east, north] = chaseAlong(path, totalKm - 0.05).center;
      expect(chaseAlong(later, 2 + totalKm - 0.05).center).toEqual([expect.closeTo(east, 12), expect.closeTo(north, 12)]);
    });
  });

  describe('chaseAlong', () => {
    test('rounds a sharp bend: the camera sits inside it, facing from before it to past it', () => {
      const { path, facts } = cornered();
      const corner = facts.coordinateOf(stationId('c'));
      const target = chaseAlong(path, path[0]!.track.lengthKm);
      // Inside the corner: west of C, the way it came, and north, the way it goes.
      expect(target.center[0]).toBeLessThan(corner[0]);
      expect(target.center[1]).toBeGreaterThan(corner[1]);
      expect(target.behind[0]).toBeLessThan(corner[0]);
      expect(target.ahead[1]).toBeGreaterThan(corner[1]);
    });

    test('faces back the way it came for a front running backwards, as a closed stretch retracts', () => {
      const { path, facts } = cornered();
      const corner = facts.coordinateOf(stationId('c'));
      const target = chaseAlong(path, path[0]!.track.lengthKm, true);
      // From past the corner, north, towards before it, west.
      expect(target.behind[1]).toBeGreaterThan(corner[1]);
      expect(target.ahead[0]).toBeLessThan(corner[0]);
    });

    test('sits on the front itself where the stretch starts and ends', () => {
      const { path, facts } = cornered();
      expect(chaseAlong(path, 0).center).toEqual(facts.coordinateOf(stationId('b')));
      expect(chaseAlong(path, 100).center).toEqual(facts.coordinateOf(stationId('d')));
    });

    test('sits on the front on straight track, near either end as in the middle: nothing to round', () => {
      const { path, totalKm } = straight();
      for (const km of [0.05, totalKm / 2, totalKm - 0.05]) {
        const [east, north] = pointAlong(path, km);
        expect(chaseAlong(path, km).center).toEqual([expect.closeTo(east, 12), expect.closeTo(north, 12)]);
      }
    });
  });

  describe('chaseOf', () => {
    test('rides along with the front as it is drawn: on it where it grows from, and where it has grown to, waiting there with it', () => {
      const { course, facts } = cornered();
      expect(chaseOf(course, 0).center).toEqual(facts.coordinateOf(stationId('b')));
      expect(chaseOf(course, course.drawSeconds).center).toEqual(facts.coordinateOf(stationId('d')));
      expect(chaseOf(course, course.drawSeconds + 3).center).toEqual(facts.coordinateOf(stationId('d')));
    });
  });

  describe('bearingBetween', () => {
    test('is the way from one point to another, clockwise from north, and none between two about the same', () => {
      expect(bearingBetween([0, 51], [0, 52])).toBe(0);
      expect(bearingBetween([0, 51], [1, 51])).toBeCloseTo(90, 9);
      expect(bearingBetween([0, 52], [0, 51])).toBeCloseTo(180, 9);
      expect(bearingBetween([0.5, 51.5], [0.5, 51.5])).toBeNull();
    });
  });

  describe('rideBearingsOf', () => {
    test('faces as it was as the ride starts, then every step until the stretch is drawn, turning the shorter way, a little at a time, to face the way the line goes', () => {
      const { course } = cornered();
      // Facing a little south of west, the line going east: the shorter way round is through south.
      const bearings = rideBearingsOf(course, 0, 260, 1);
      expect(bearings).toHaveLength(Math.ceil(course.drawSeconds / RIDE_STEP_SECONDS) + 1);
      expect(bearings[0]).toBe(260);
      expect(required(bearings[1], 'the first turn')).toBeLessThan(260);
      const turns = bearings.slice(1).map((bearing, step) => Math.abs(turnBetween(required(bearings[step], 'the bearing before'), bearing)));
      expect(Math.max(...turns)).toBeLessThan(10);
    });

    test('turns at its rate, in real time: on straight track, the same share of the way left each moment, at any speed', () => {
      const { path, totalKm } = straight();
      // Straight east, drawn over three seconds.
      const east: RideCourse = { path, backwards: false, drawSeconds: 3, frontAt: seconds => (totalKm * seconds) / 3 };
      const afterASecond = 90 * (1 - Math.exp(-TURN_RATE));
      expect(rideBearingsOf(east, 0, 0, 1)[30]).toBeCloseTo(afterASecond, 9);
      expect(rideBearingsOf(east, 0, 0, 2)[60]).toBeCloseTo(afterASecond, 9);
    });

    test('turns as fast in real time at any speed: the faster the play, the less it has turned by the same point in it', () => {
      const { course } = cornered();
      const turnedBy = (speed: number) => Math.abs(turnBetween(0, required(rideBearingsOf(course, 0, 0, speed)[10], 'the tenth step')));
      expect(turnedBy(2)).toBeLessThan(turnedBy(1));
      expect(turnedBy(2)).toBeGreaterThan(0);
    });

    test('keeps the way it faces where the line gives none, and rides from later as far as is left', () => {
      expect(new Set(rideBearingsOf(NOWHERE, 0, 33, 1))).toEqual(new Set([33]));
      const { course } = cornered();
      expect(rideBearingsOf(course, course.drawSeconds / 2, 0, 1)).toHaveLength(Math.ceil(course.drawSeconds / 2 / RIDE_STEP_SECONDS) + 1);
      expect(rideBearingsOf(course, course.drawSeconds, 45, 1)).toEqual([45]);
    });
  });

  describe('ridePoseAt', () => {
    test('is close up and tilted on the line round the front, facing as its turn has come to, between two steps part way from one to the next', () => {
      const { course } = cornered();
      const bearings = rideBearingsOf(course, 0, 0, 1);
      const ride = { course, drawStart: 10, fromSeconds: 0, bearings };
      const [east, north] = chaseOf(course, 4 * RIDE_STEP_SECONDS).center;
      expect(ridePoseAt(ride, 10 + 4 * RIDE_STEP_SECONDS)).toEqual({
        center: [expect.closeTo(east, 12), expect.closeTo(north, 12)],
        zoom: CLOSE_UP_ZOOM,
        pitch: VIEW_3D_PITCH,
        bearing: expect.closeTo(required(bearings[4], 'the fourth'), 9),
      });
      const between = ridePoseAt(ride, 10 + 4.5 * RIDE_STEP_SECONDS);
      expect(between.bearing).toBeCloseTo((required(bearings[4], 'the fourth') + required(bearings[5], 'the fifth')) / 2, 9);
    });

    test('is held to the ride: where it starts before it, and as the stretch is drawn whole after', () => {
      const { course } = cornered();
      const bearings = rideBearingsOf(course, 1, 0, 1);
      const ride = { course, drawStart: 10, fromSeconds: 1, bearings };
      expect(ridePoseAt(ride, 0)).toEqual(ridePoseAt(ride, 11));
      expect(ridePoseAt(ride, 11).bearing).toBe(0);
      expect(ridePoseAt(ride, 100)).toEqual({ ...ridePoseAt(ride, 10 + course.drawSeconds), bearing: bearings.at(-1) });
    });
  });
});
