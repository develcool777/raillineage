import { describe, expect, test } from 'vitest';
import { easeOutBack, toHundredth } from '../../../src/support/drawing.utils';

describe('DrawingUtils', () => {
  describe('easeOutBack', () => {
    test('overshoots on the way, then settles on 1', () => {
      expect(easeOutBack(0)).toBeCloseTo(0);
      expect(easeOutBack(0.6)).toBeGreaterThan(1);
      expect(easeOutBack(1)).toBe(1);
    });
  });

  describe('toHundredth', () => {
    test('rounds a value a layer is set to each frame to a hundredth', () => {
      expect([0.333, 0.335, 0.999, 1].map(toHundredth)).toEqual([0.33, 0.34, 1, 1]);
    });
  });
});
