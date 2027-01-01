import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { segmentId, stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { frontKmAt, growthSeconds } from '../../../src/planning/growth.utils';
import { chaseAlong, chaseKmAt, pointAlong, withTrack } from '../../../src/steps/animation.utils';
import { stepAfter, stretchIn } from '../../support/stepFrames.utils';

/** 2 km a second, a second to reach it from a stop, a second at each station: 1 km to speed up, 1 to brake. */
const PACE = { kmPerSecond: 2, rampSeconds: 1, stationSeconds: 1 };
/**
 * Red's 1910 stretch, B – C – D, turned at C: D is 1 km north of C, not east.
 *
 * @returns The way a camera follows along it, with its track, and the facts of the network it plays on.
 */
const cornered = () => {
  const network = tinyNetwork();
  const corner = network.stations[stationId('c')]!.coordinate;
  const north: [number, number] = [corner[0], corner[1] + 0.009];
  network.stations[stationId('d')]!.coordinate = north;
  network.segments[2]!.coordinates = [corner, north];
  const { playback, animation } = stepAfter(network, '1905-01-01');
  return { path: withTrack(stretchIn(animation.change).path, playback.facts), facts: playback.facts };
};

describe('StepAnimationUtils', () => {
  describe('chaseKmAt', () => {
    // A station every 3 km: 2.5 s to each, then a second standing there, 14 s in all.
    const stops = [3, 6, 9, 12];
    const drawSeconds = growthSeconds(stops, 12, PACE);
    const frontAt = (seconds: number) => frontKmAt(seconds, stops, 12, PACE);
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
  });
});
