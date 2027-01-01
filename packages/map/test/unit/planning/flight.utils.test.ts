import type { LngLat } from '@raillineage/utils/geometry.types';
import { describe, expect, test } from 'vitest';
import { FLIGHT_CURVE } from '../../../src/planning/camera.constants';
import type { CameraFrame, CameraMove, CameraPose } from '../../../src/planning/camera.types';
import { easedAt, easeOf, flightOf, turnBetween } from '../../../src/planning/flight.utils';
import { mercatorOf, pixelsBetween } from '../../../src/planning/mercator.utils';

/** A video's frame. */
const FRAME: CameraFrame = { width: 1920, height: 1080, cover: { top: 0, right: 0, bottom: 0, left: 0 } };

/**
 * A pose, flat and facing north unless told.
 *
 * @param center - Where it looks.
 * @param zoom - How close.
 * @param turn - Which way it faces, and how far it is tilted.
 * @returns The pose.
 */
const poseAt = (center: LngLat, zoom: number, turn: Partial<Pick<CameraPose, 'bearing' | 'pitch'>> = {}): CameraPose => ({
  center,
  zoom,
  bearing: 0,
  pitch: 0,
  ...turn,
});

/**
 * A pose, as near as the map's world places it: what a move from it starts at.
 *
 * @param pose - The pose.
 * @returns A matcher for it, to a rounding.
 */
const poseNear = (pose: CameraPose) => ({
  center: [expect.closeTo(pose.center[0], 9), expect.closeTo(pose.center[1], 9)],
  zoom: expect.closeTo(pose.zoom, 9),
  bearing: expect.closeTo(pose.bearing, 9),
  pitch: expect.closeTo(pose.pitch, 9),
});

/**
 * A move sampled at every hundredth of its time.
 *
 * @param move - The move.
 * @returns Its poses, from its start to its end.
 */
const sampled = (move: CameraMove): CameraPose[] => Array.from({ length: 101 }, (_, step) => move(step / 100));

/**
 * How far along the way from one point to another a third is, in the map's world, across it and down it.
 *
 * @param from - Where the way starts.
 * @param to - Where it ends.
 * @param point - The point, on the way.
 * @returns The share of the way across, and down: 0..1 each, the same on a straight way.
 */
const sharesOfWay = (from: LngLat, to: LngLat, point: LngLat): [number, number] => {
  const [fromX, fromY] = mercatorOf(from);
  const [toX, toY] = mercatorOf(to);
  const [x, y] = mercatorOf(point);
  return [(x - fromX) / (toX - fromX), (y - fromY) / (toY - fromY)];
};

/**
 * The share of a move's time by which it has made some share of the move, eased (`easedAt` the other way).
 *
 * @param made - The share of the move made.
 * @returns The share of its time.
 */
const shareMaking = (made: number): number => {
  let [low, high] = [0, 1];
  for (let halving = 0; halving < 60; halving++) {
    const middle = (low + high) / 2;
    [low, high] = easedAt(middle) < made ? [middle, high] : [low, middle];
  }
  return (low + high) / 2;
};

describe('FlightUtils', () => {
  describe('easedAt', () => {
    test("is MapLibre's easing, the CSS ease: slow to set off, quick through, slow to arrive, from none of the move to all of it", () => {
      expect([easedAt(-1), easedAt(0), easedAt(1), easedAt(2)]).toEqual([0, 0, 1, 1]);
      expect([0.1, 0.25, 0.5, 0.75, 0.9].map(easedAt)).toEqual([
        expect.closeTo(0.0947963, 6),
        expect.closeTo(0.4085106, 6),
        expect.closeTo(0.8024034, 6),
        expect.closeTo(0.960459, 6),
        expect.closeTo(0.9943165, 6),
      ]);
    });
  });

  describe('turnBetween', () => {
    test('turns the shorter way round, clockwise positive, never more than half a turn', () => {
      expect([turnBetween(10, 30), turnBetween(350, 10), turnBetween(10, 350), turnBetween(170, -90), turnBetween(0, 720)]).toEqual([20, 20, -20, 100, 0]);
    });
  });

  describe('easeOf', () => {
    const from = poseAt([14.4, 50.08], 12);

    test('sets off where it is and ends where it goes, its zoom changing as far as the move is eased, turning the shorter way', () => {
      const to = poseAt([14.5, 50.1], 14, { bearing: -20, pitch: 60 });
      const move = easeOf({ ...from, bearing: 350 }, to);
      expect(move(0)).toEqual(poseNear({ ...from, bearing: 350 }));
      expect(move(1)).toBe(to);
      expect(move(0.5).zoom).toBeCloseTo(12 + 2 * easedAt(0.5), 9);
      expect(move(0.5).pitch).toBeCloseTo(60 * easedAt(0.5), 9);
      // From 350° back to 340°, never round the other way.
      expect(sampled(move).every(pose => turnBetween(350, pose.bearing) <= 1e-9 && turnBetween(350, pose.bearing) >= -10 - 1e-9)).toBe(true);
    });

    test("closing in, its centre goes ahead of its zoom, so what it closes in on is in view, drawing back behind it: by the zoom's change, twice the ease's at most, or half", () => {
      const made = easedAt(0.3);
      const alongAt = (zoom: number) => sharesOfWay(from.center, [14.5, 50.08], easeOf(from, poseAt([14.5, 50.08], zoom))(0.3).center)[0];
      expect([14, 12.5, 12, 11.5, 10].map(alongAt)).toEqual([
        expect.closeTo(made * 2 ** (1 - made), 9),
        expect.closeTo(made * Math.SQRT2 ** (1 - made), 9),
        expect.closeTo(made, 9),
        expect.closeTo(made * Math.SQRT1_2 ** (1 - made), 9),
        expect.closeTo(made * 0.5 ** (1 - made), 9),
      ]);
    });

    test('goes straight there, as far down the map as across it at every moment', () => {
      const to = poseAt([14.5, 50.2], 13);
      const move = easeOf(from, to);
      for (const share of [0.2, 0.5, 0.8]) {
        const [across, down] = sharesOfWay(from.center, to.center, move(share).center);
        expect(down).toBeCloseTo(across, 9);
      }
    });

    test('tilts back down as evenly as it tilts up', () => {
      const tilted = poseAt([14.4, 50.08], 15, { pitch: 60 });
      expect(easeOf(tilted, poseAt([14.4, 50.08], 15))(0.5).pitch).toBeCloseTo(60 * (1 - easedAt(0.5)), 9);
    });
  });

  describe('flightOf', () => {
    test('sets off where it is and ends where it goes, rising on the way: never lower than either end, the higher the farther', () => {
      const from = poseAt([14.4, 50.08], 15);
      const near = poseAt([14.43, 50.08], 15, { bearing: -20, pitch: 60 });
      const far = poseAt([14.7, 50.08], 15, { bearing: -20, pitch: 60 });
      const nearFlight = flightOf(from, near, null, FRAME);
      const farFlight = flightOf(from, far, null, FRAME);
      expect(nearFlight(0)).toEqual(poseNear(from));
      expect(farFlight(1)).toBe(far);
      const highest = (move: CameraMove) => Math.min(...sampled(move).map(pose => pose.zoom));
      expect(highest(nearFlight)).toBeLessThan(15);
      expect(highest(farFlight)).toBeLessThan(highest(nearFlight));
      expect(farFlight(0.5).pitch).toBeCloseTo(60 * easedAt(0.5), 9);
    });

    test("rises as high as it is told, MapLibre's way: its curve flattened to top out there, near enough", () => {
      const flight = flightOf(poseAt([14.4, 50.08], 15), poseAt([14.9, 50.08], 15), 12, FRAME);
      expect(Math.min(...sampled(flight).map(pose => pose.zoom))).toBeCloseTo(12, 1);
      const unbound = flightOf(poseAt([14.4, 50.08], 15), poseAt([14.9, 50.08], 15), null, FRAME);
      expect(Math.min(...sampled(unbound).map(pose => pose.zoom))).toBeLessThan(11.5);
    });

    test('only zooms where it has no way to cross, and only turns where it neither crosses nor zooms', () => {
      const from = poseAt([14.4, 50.08], 12);
      const zooming = sampled(flightOf(from, poseAt([14.4, 50.08], 15), null, FRAME));
      expect(new Set(zooming.map(pose => pose.center.join(',')))).toEqual(new Set(['14.4,50.08']));
      expect(zooming.at(-1)?.zoom).toBe(15);
      expect(zooming.every((pose, step) => step === 0 || pose.zoom >= (zooming[step - 1]?.zoom ?? 0))).toBe(true);
      // Its zoom as far as the move is eased, in or out.
      expect(zooming[30]?.zoom).toBeCloseTo(12 + 3 * easedAt(0.3), 9);
      expect(flightOf(poseAt([14.4, 50.08], 15), from, null, FRAME)(0.3).zoom).toBeCloseTo(15 - 3 * easedAt(0.3), 9);
      const turning = flightOf(from, { ...from, bearing: 90 }, null, FRAME);
      expect(turning(0.5)).toEqual(poseNear({ ...from, bearing: 90 * easedAt(0.5) }));
    });

    test('flies straight over, as far down the map as across it at every moment', () => {
      const from = poseAt([14.4, 50.08], 15);
      const to = poseAt([14.7, 50.2], 15);
      const flight = flightOf(from, to, null, FRAME);
      for (const share of [0.2, 0.5, 0.8]) {
        const [across, down] = sharesOfWay(from.center, to.center, flight(share).center);
        expect(down).toBeCloseTo(across, 9);
      }
    });

    test('ending as close as it set off, tops out half-way there, as high as its curve and the way across say', () => {
      const from = poseAt([14.4, 50.08], 15);
      const to = poseAt([14.7, 50.2], 15);
      const halfway = flightOf(from, to, null, FRAME)(shareMaking(0.5));
      // Van Wijk and Nuij's top: its width √(1 + b²) times what it sees as it sets off, b = ρ² × the way / (2 × that).
      const spread = (FLIGHT_CURVE ** 2 * pixelsBetween(from.center, to.center, 15)) / (2 * FRAME.width);
      expect(halfway.zoom).toBeCloseTo(15 - Math.log2(Math.hypot(1, spread)), 6);
      const [fromX, fromY] = mercatorOf(from.center);
      const [toX, toY] = mercatorOf(to.center);
      expect(mercatorOf(halfway.center)).toEqual([expect.closeTo((fromX + toX) / 2, 10), expect.closeTo((fromY + toY) / 2, 10)]);
    });
  });
});
