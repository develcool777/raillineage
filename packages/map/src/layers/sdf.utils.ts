import { clamp } from '@raillineage/utils/number.utils';
import type { StyleImageMetadata } from 'maplibre-gl';
import type { MapImage } from './image.types';

/**
 * How far a signed distance runs in an image's alpha, pixels: MapLibre's own SDF radius, each pixel
 * an eighth of the alpha's range, as its glyphs' (TinySDF's) are. A shape keeps this much clear of
 * its image's edge.
 */
export const SDF_RADIUS = 8;

/** Where a shape's edge falls in its alpha, as MapLibre draws an SDF: inside above it, outside below. */
const SDF_EDGE = 0.75;

/**
 * How far a point is outside a rounded box, pixels: negative inside it.
 *
 * @param x - Across, from the box's centre.
 * @param y - Down, from the box's centre.
 * @param halfWidth - Half the box's width.
 * @param halfHeight - Half its height.
 * @param radius - Its corners' radius.
 * @returns The signed distance.
 */
export const outsideBox = (x: number, y: number, halfWidth: number, halfHeight: number, radius: number): number => {
  const across = Math.abs(x) - (halfWidth - radius);
  const down = Math.abs(y) - (halfHeight - radius);
  return Math.hypot(Math.max(across, 0), Math.max(down, 0)) + Math.min(Math.max(across, down), 0) - radius;
};

/**
 * A square image of a shape as a signed distance field (`sdf`): a layer colours it (`icon-color`),
 * sharp at any size.
 *
 * @param size - Its side, pixels.
 * @param outside - How far a point is outside the shape, pixels, across and down from the image's centre.
 * @param options - How MapLibre lays it out.
 * @returns The image.
 */
export const sdfImage = (size: number, outside: (x: number, y: number) => number, options: Partial<StyleImageMetadata>): MapImage => {
  const data = new Uint8Array(size * size * 4);
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++) {
      const pixel = (row * size + column) * 4;
      data.fill(255, pixel, pixel + 3);
      data[pixel + 3] = Math.round(255 * clamp(SDF_EDGE - outside(column + 0.5 - size / 2, row + 0.5 - size / 2) / SDF_RADIUS, 0, 1));
    }
  return { image: { width: size, height: size, data }, options: { ...options, sdf: true } };
};
