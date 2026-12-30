import { clamp } from '@raillineage/utils/number.utils';

/**
 * Slow in, slow out: how what plays in one sweep eases, a stretch's front not ridden among them, and the
 * map's blends and fades.
 *
 * @param fraction - Linear progress, 0..1.
 * @returns Eased progress, 0..1.
 */
export const easeInOut = (fraction: number): number => -(Math.cos(Math.PI * fraction) - 1) / 2;

/**
 * How far through a sweep it is once it has eased so far: `easeInOut` the other way, so a time can be
 * worked out from where a sweep has got to.
 *
 * @param eased - Eased progress, 0..1.
 * @returns Linear progress, 0..1.
 */
export const fractionEasedTo = (eased: number): number => Math.acos(1 - 2 * clamp(eased, 0, 1)) / Math.PI;
