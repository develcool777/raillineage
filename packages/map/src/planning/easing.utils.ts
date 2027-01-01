/**
 * Slow in, slow out: how what plays in one sweep eases, a stretch's front not ridden among them, and the
 * map's blends and fades.
 *
 * @param fraction - Linear progress, 0..1.
 * @returns Eased progress, 0..1.
 */
export const easeInOut = (fraction: number): number => -(Math.cos(Math.PI * fraction) - 1) / 2;
