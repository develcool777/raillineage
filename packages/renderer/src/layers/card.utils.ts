import { clamp } from '@raillineage/core/number.utils';
import type { CardImage } from './card.types';
import { CARD_IMAGE } from './ids.constants';

/**
 * How far a signed distance runs in the image's alpha, pixels: MapLibre's own SDF radius, each pixel
 * an eighth of the alpha's range, as its glyphs' (TinySDF's) are.
 */
const SDF_RADIUS = 8;

/** Where the card's edge falls in its alpha, as MapLibre draws an SDF: inside above it, outside below. */
const SDF_EDGE = 0.75;

/**
 * How far a point is outside a rounded box, pixels: negative inside it.
 *
 * @param x - Across, from the box's centre.
 * @param y - Down, from the box's centre.
 * @param half - Half the box's side.
 * @param radius - Its corners' radius.
 * @returns The signed distance.
 */
const outsideBox = (x: number, y: number, half: number, radius: number): number => {
  const across = Math.abs(x) - (half - radius);
  const down = Math.abs(y) - (half - radius);
  return Math.hypot(Math.max(across, 0), Math.max(down, 0)) + Math.min(Math.max(across, down), 0) - radius;
};

/**
 * The box a card on the map stands on, as MapLibre takes an image: a rounded square as a signed
 * distance field (`sdf`), so a layer colours it with the theme (`icon-color`), sharp at any size; its
 * middle stretching to fit the text over it (`icon-text-fit`), its corners kept round.
 *
 * @returns The image, and how MapLibre lays it out.
 */
export const cardImage = (): CardImage => {
  const { size, radius, pixelRatio } = CARD_IMAGE;
  const half = size / 2 - SDF_RADIUS;
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++) {
      const outside = outsideBox(column + 0.5 - size / 2, row + 0.5 - size / 2, half, radius);
      const pixel = (row * size + column) * 4;
      data.fill(255, pixel, pixel + 3);
      data[pixel + 3] = Math.round(255 * clamp(SDF_EDGE - outside / SDF_RADIUS, 0, 1));
    }
  // The middle, clear of the corners, stretches; the text sits within it.
  const stretch: [number, number] = [SDF_RADIUS + radius, size - SDF_RADIUS - radius];
  return {
    image: { width: size, height: size, data },
    options: { pixelRatio, sdf: true, stretchX: [stretch], stretchY: [stretch], content: [stretch[0], stretch[0], stretch[1], stretch[1]] },
  };
};
