import { describe, expect, test } from 'vitest';
import { outsideBox, SDF_RADIUS, sdfImage } from '../../../src/layers/sdf.utils';

describe('SdfUtils', () => {
  describe('outsideBox', () => {
    test('is negative inside a box, nought on its edge, and rounds its corners by their radius', () => {
      expect([outsideBox(0, 0, 10, 4, 1), outsideBox(10, 0, 10, 4, 1), outsideBox(0, 6, 10, 4, 1)]).toEqual([-4, 0, 2]);
      // A square corner's point is outside a rounded one.
      expect(outsideBox(10, 4, 10, 4, 2)).toBeGreaterThan(0);
    });
  });

  describe('sdfImage', () => {
    test("is white RGBA, its alpha falling across the shape's edge an eighth a pixel, as MapLibre reads an SDF", () => {
      const size = 32;
      const { image, options } = sdfImage(size, (x, y) => Math.hypot(x, y) - 4, { pixelRatio: 2 });
      const alphaAt = (column: number) => (image.data[((size / 2) * size + column) * 4 + 3] ?? 0) / 255;
      expect([image.width, image.height, options]).toEqual([size, size, { pixelRatio: 2, sdf: true }]);
      expect(image.data.every((value, offset) => offset % 4 === 3 || value === 255)).toBe(true);
      expect([alphaAt(size / 2), alphaAt(size / 2 + 4 + SDF_RADIUS)]).toEqual([1, 0]);
      expect(alphaAt(size / 2 + 4) - alphaAt(size / 2 + 5)).toBeCloseTo(1 / SDF_RADIUS, 1);
    });
  });
});
