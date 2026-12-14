import { CARD_IMAGE } from './ids.constants';
import type { MapImage } from './image.types';
import { outsideBox, SDF_RADIUS, sdfImage } from './sdf.utils';

/**
 * The box a card on the map stands on, as MapLibre takes an image: a rounded square as a signed
 * distance field, so a layer colours it with the theme, sharp at any size; its middle stretching to
 * fit the text over it (`icon-text-fit`), its corners kept round.
 *
 * @returns The image, and how MapLibre lays it out.
 */
export const cardImage = (): MapImage => {
  const { size, radius, pixelRatio } = CARD_IMAGE;
  const half = size / 2 - SDF_RADIUS;
  // The middle, clear of the corners, stretches; the text sits within it.
  const stretch: [number, number] = [SDF_RADIUS + radius, size - SDF_RADIUS - radius];
  return sdfImage(size, (x, y) => outsideBox(x, y, half, half, radius), {
    pixelRatio,
    stretchX: [stretch],
    stretchY: [stretch],
    content: [stretch[0], stretch[0], stretch[1], stretch[1]],
  });
};
