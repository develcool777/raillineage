import { describe, expect, test } from 'vitest';
import { cardImage } from '../../../src/layers/card.utils';
import { CARD_IMAGE } from '../../../src/layers/ids.constants';

/**
 * The image's alpha at a pixel, as MapLibre reads an SDF: above 0.75 inside the box, below it outside.
 *
 * @param data - The image's pixels.
 * @param column - Across.
 * @param row - Down.
 * @returns The alpha, 0 to 1.
 */
const alphaAt = (data: Uint8Array, column: number, row: number): number => (data[(row * CARD_IMAGE.size + column) * 4 + 3] ?? 0) / 255;

describe('cardImage', () => {
  const { image, options } = cardImage();
  const { size } = CARD_IMAGE;

  test('is a white square of RGBA pixels, as MapLibre takes an image to colour as an SDF', () => {
    expect([image.width, image.height, image.data.length, options.sdf, options.pixelRatio]).toEqual([size, size, size * size * 4, true, CARD_IMAGE.pixelRatio]);
    expect(image.data.every((value, offset) => offset % 4 === 3 || value === 255)).toBe(true);
  });

  test('is inside the box at its middle, outside it at its edge and past its rounded corner, fading across the edge', () => {
    const middle = size / 2;
    expect(alphaAt(image.data, middle, middle)).toBe(1);
    expect(alphaAt(image.data, 0, middle)).toBe(0);
    // The corner's diagonal is outside a rounded box though inside a square one.
    expect(alphaAt(image.data, 9, 9)).toBeLessThan(0.75);
    // Across the edge the alpha falls an eighth for each pixel.
    const across = [6, 7, 8, 9, 10].map(column => alphaAt(image.data, column, middle));
    expect(across).toEqual(across.toSorted((first, second) => first - second));
    expect(across.some(alpha => alpha > 0.75) && across.some(alpha => alpha < 0.75)).toBe(true);
  });

  test('stretches only its middle, clear of the corners, and lays its text within it', () => {
    const [[start, end]] = options.stretchX as [[number, number]];
    expect(start).toBeGreaterThan(CARD_IMAGE.radius);
    expect(end).toBe(size - start);
    expect(options.stretchY).toEqual(options.stretchX);
    expect(options.content).toEqual([start, start, end, end]);
  });
});
