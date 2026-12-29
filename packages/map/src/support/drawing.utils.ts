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
