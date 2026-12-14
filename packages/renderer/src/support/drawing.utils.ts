/**
 * A colour's red, green and blue.
 *
 * @param hex - `#rrggbb`.
 * @returns Its channels, 0..255.
 */
export const channelsOf = (hex: string): [number, number, number] =>
  [1, 3, 5].map(start => Number.parseInt(hex.slice(start, start + 2), 16)) as [number, number, number];

/** Ink dark enough to read on a light colour. */
const DARK_INK = '#16181d';

/** A colour's relative luminance above which dark ink reads on it better than white. */
const DARK_INK_FROM = 0.4;

/**
 * How light a colour looks, as WCAG measures it: each channel made linear, weighted as the eye sees it.
 *
 * @param hex - `#rrggbb`.
 * @returns Its relative luminance, 0 (black) to 1 (white).
 */
const luminanceOf = (hex: string): number => {
  const [red, green, blue] = channelsOf(hex).map(channel => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

/**
 * The ink that reads on a colour, as a mark drawn on a line is: dark on a light one, white on a dark
 * one; chosen by the colour, never by the line.
 *
 * @param hex - `#rrggbb`.
 * @returns `#rrggbb`.
 */
export const inkOn = (hex: string): string => (luminanceOf(hex) > DARK_INK_FROM ? DARK_INK : '#ffffff');

/**
 * A value a layer is set to each frame, as it is set: to a hundredth, finer than a frame shows, so one
 * that moves less is not set again.
 *
 * @param value - The value.
 * @returns It to a hundredth.
 */
export const toHundredth = (value: number): number => Math.round(value * 100) / 100;

/**
 * Slow in, slow out.
 *
 * @param fraction - Linear progress, 0..1.
 * @returns Eased progress, 0..1.
 */
export const easeInOut = (fraction: number): number => -(Math.cos(Math.PI * fraction) - 1) / 2;

/** How far `easeOutBack` overshoots. */
const OVERSHOOT = 1.70158;

/**
 * Overshoots a little, then settles: a pop-in.
 *
 * @param fraction - Linear progress, 0..1.
 * @returns Eased progress, peaking slightly above 1 before ending on 1.
 */
export const easeOutBack = (fraction: number): number => 1 + (OVERSHOOT + 1) * (fraction - 1) ** 3 + OVERSHOOT * (fraction - 1) ** 2;
