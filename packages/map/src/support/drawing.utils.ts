import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Whether a MapLibre map has drawn all it was given: its style and all that was last sent to it loaded and painted,
 * no change waiting for its next paint (`loaded`), and the tiles in view loaded. The map's, the minimap's and a
 * still's alike.
 *
 * @param map - The map.
 * @returns Whether it is drawn.
 */
export const isDrawn = (map: Pick<MapLibreMap, 'loaded' | 'areTilesLoaded'>): boolean => map.loaded() && map.areTilesLoaded();

/**
 * A value a layer is set to each frame, as it is set: to a hundredth, finer than a frame shows, so one
 * that moves less is not set again.
 *
 * @param value - The value.
 * @returns It to a hundredth.
 */
export const toHundredth = (value: number): number => Math.round(value * 100) / 100;

/** How far `easeOutBack` overshoots. */
const OVERSHOOT = 1.70158;

/**
 * Overshoots a little, then settles: a pop-in.
 *
 * @param fraction - Linear progress, 0..1.
 * @returns Eased progress, peaking slightly above 1 before ending on 1.
 */
export const easeOutBack = (fraction: number): number => 1 + (OVERSHOOT + 1) * (fraction - 1) ** 3 + OVERSHOOT * (fraction - 1) ** 2;
