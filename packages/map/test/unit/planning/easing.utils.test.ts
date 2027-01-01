import { describe, expect, test } from 'vitest';
import { easeInOut, fractionEasedTo } from '../../../src/planning/easing.utils';

describe('EasingUtils', () => {
  describe('easeInOut', () => {
    test('starts and ends on its bounds, half-way at the middle, slow at either end', () => {
      expect(easeInOut(0)).toBeCloseTo(0);
      expect(easeInOut(0.5)).toBeCloseTo(0.5);
      expect(easeInOut(1)).toBe(1);
      expect(easeInOut(0.1)).toBeLessThan(0.1);
      expect(easeInOut(0.9)).toBeGreaterThan(0.9);
    });
  });

  describe('fractionEasedTo', () => {
    test('finds how far through a sweep it is from how far it has eased, held to the sweep', () => {
      for (const fraction of [0, 0.1, 0.25, 0.5, 0.8, 1]) expect(fractionEasedTo(easeInOut(fraction))).toBeCloseTo(fraction);
      expect(fractionEasedTo(0.5)).toBeCloseTo(0.5);
      expect([fractionEasedTo(-0.5), fractionEasedTo(1.5)]).toEqual([0, 1]);
    });
  });
});
