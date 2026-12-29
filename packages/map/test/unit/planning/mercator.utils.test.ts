import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import type { CameraFrame } from '../../../src/planning/camera.types';
import { fitOf, lngLatAt, mercatorOf, pixelsBetween, screenOf, worldPixelsAt } from '../../../src/planning/mercator.utils';
import type { Padding } from '../../../src/transitMap.types';

/** A frame with panels over each of its edges, more over some than others: what they leave is 200 to 920 across, 30 to 550 down. */
const FRAME: CameraFrame = { width: 1000, height: 600, cover: { top: 30, right: 80, bottom: 50, left: 200 } };
/** Room kept round what is framed, more on some sides than others. */
const PADDING: Padding = { top: 40, bottom: 20, left: 60, right: 10 };
/** A box a city's network might fill: as it is framed facing north, its height bounds it. */
const BOX: Bounds = [
  [14.3, 50],
  [14.6, 50.15],
];
/** A box much wider than it is tall: its width bounds it. */
const WIDE: Bounds = [
  [14.3, 50.1],
  [14.9, 50.15],
];

/**
 * Where a box's corners are drawn, the camera framing it facing a way.
 *
 * @param bounds - The box.
 * @param bearing - The way the camera faces.
 * @returns Each corner's x and y on the frame, and the box's middle's.
 */
const drawnAt = (bounds: Bounds, bearing: number) => {
  const pose = { ...required(fitOf(bounds, FRAME, PADDING, 22, bearing) ?? undefined, 'a fit'), bearing, pitch: 0 };
  const [[west, south], [east, north]] = bounds;
  const corners: LngLat[] = [
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ];
  const [westX, northY] = mercatorOf([west, north]);
  const [eastX, southY] = mercatorOf([east, south]);
  return {
    corners: corners.map(corner => screenOf(corner, pose, FRAME)),
    middle: screenOf(lngLatAt([(westX + eastX) / 2, (northY + southY) / 2]), pose, FRAME),
  };
};

/** The room the panels and the padding leave on the frame: its edges, pixels. */
const ROOM = { left: 260, right: 910, top: 70, bottom: 530 };

describe('MercatorUtils', () => {
  describe('mercatorOf', () => {
    test("places a point in MapLibre's world: 0..1 across from the antimeridian, down from the north", () => {
      expect(mercatorOf([0, 0])).toEqual([0.5, 0.5]);
      expect(mercatorOf([180, 0])).toEqual([1, 0.5]);
      expect(mercatorOf([0, 85.05112878])[1]).toBeCloseTo(0, 6);
    });
  });

  describe('lngLatAt', () => {
    test('is the point at a place in the world: where it places a point, undone', () => {
      expect(lngLatAt([0.5, 0.5])).toEqual([0, 0]);
      const [longitude, latitude] = lngLatAt(mercatorOf([14.42, 50.08]));
      expect([longitude, latitude]).toEqual([expect.closeTo(14.42, 12), expect.closeTo(50.08, 12)]);
    });
  });

  describe('worldPixelsAt', () => {
    test("is the whole world across in the map's pixels: a tile at zoom 0, twice as many each zoom in", () => {
      expect([0, 1, 10].map(zoom => worldPixelsAt(zoom))).toEqual([512, 1024, 524_288]);
    });
  });

  describe('screenOf', () => {
    test("draws the camera's centre in the middle of what the panels leave, and a point east of it to its right, as far as the world's pixels at its zoom", () => {
      const pose = { center: [0, 0] as LngLat, zoom: 0, bearing: 0, pitch: 0 };
      expect(screenOf([0, 0], pose, FRAME)).toEqual([560, 290]);
      const [right, down] = screenOf([90, 0], pose, FRAME);
      expect([right, down]).toEqual([expect.closeTo(688, 9), expect.closeTo(290, 9)]);
    });

    test('turns the world under a camera facing another way: facing east, a point east of it is drawn above it', () => {
      const [right, down] = screenOf([90, 0], { center: [0, 0], zoom: 0, bearing: 90, pitch: 0 }, FRAME);
      expect([right, down]).toEqual([expect.closeTo(560, 9), expect.closeTo(162, 9)]);
    });
  });

  describe('pixelsBetween', () => {
    test('is how far apart two points are drawn at a zoom', () => {
      expect(pixelsBetween([0, 0], [90, 0], 1)).toBeCloseTo(256, 9);
      expect(pixelsBetween([14.42, 50.08], [14.42, 50.08], 15)).toBe(0);
    });
  });

  describe('fitOf', () => {
    test('frames a box as close as puts it inside the room the panels and the padding leave, filling it one way, its middle in the middle of the room', () => {
      for (const [bounds, bearing] of [BOX, WIDE].flatMap(box => [0, -20, 90].map(turn => [box, turn] as const))) {
        const { corners, middle } = drawnAt(bounds, bearing);
        const across = corners.map(([x]) => x);
        const down = corners.map(([, y]) => y);
        expect(Math.min(...across)).toBeGreaterThanOrEqual(ROOM.left - 1e-6);
        expect(Math.max(...across)).toBeLessThanOrEqual(ROOM.right + 1e-6);
        expect(Math.min(...down)).toBeGreaterThanOrEqual(ROOM.top - 1e-6);
        expect(Math.max(...down)).toBeLessThanOrEqual(ROOM.bottom + 1e-6);
        const filled = Math.max(
          (Math.max(...across) - Math.min(...across)) / (ROOM.right - ROOM.left),
          (Math.max(...down) - Math.min(...down)) / (ROOM.bottom - ROOM.top),
        );
        expect(filled).toBeCloseTo(1, 9);
        expect(middle).toEqual([expect.closeTo((ROOM.left + ROOM.right) / 2, 6), expect.closeTo((ROOM.top + ROOM.bottom) / 2, 6)]);
      }
    });

    test('frames a wide box from further out facing across it than along it', () => {
      const along = required(fitOf(BOX, FRAME, PADDING, 22, 0) ?? undefined, 'a fit along');
      const across = required(fitOf(BOX, FRAME, PADDING, 22, 90) ?? undefined, 'a fit across');
      expect(across.zoom).toBeLessThan(along.zoom);
    });

    test('comes no closer than it may, the box in the middle of the room; and frames nothing where the padding leaves no room', () => {
      const station: Bounds = [
        [14.42, 50.08],
        [14.42, 50.08],
      ];
      const close = required(fitOf(station, FRAME, PADDING, 15.5, 0) ?? undefined, 'a fit of a point');
      expect(close.zoom).toBe(15.5);
      const [x, y] = screenOf([14.42, 50.08], { ...close, bearing: 0, pitch: 0 }, FRAME);
      expect([x, y]).toEqual([expect.closeTo((ROOM.left + ROOM.right) / 2, 6), expect.closeTo((ROOM.top + ROOM.bottom) / 2, 6)]);
      expect(fitOf(BOX, FRAME, { ...PADDING, left: 800 }, 22, 0)).toBeNull();
      // None at all across, or down.
      expect(fitOf(BOX, FRAME, { ...PADDING, left: 710 }, 22, 0)).toBeNull();
      expect(fitOf(BOX, FRAME, { ...PADDING, top: 500 }, 22, 0)).toBeNull();
    });
  });
});
