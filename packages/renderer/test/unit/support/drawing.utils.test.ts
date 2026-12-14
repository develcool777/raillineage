import { describe, expect, test } from 'vitest';
import { channelsOf, easeInOut, easeOutBack, inkOn, toHundredth } from '../../../src/support/drawing.utils';

describe('ColorUtils', () => {
  describe('channelsOf', () => {
    test("reads a colour's red, green and blue", () => {
      expect(channelsOf('#0b7aff')).toEqual([0x0b, 0x7a, 0xff]);
    });
  });

  describe('inkOn', () => {
    test('writes dark on a light colour and white on a dark one, by how light it looks, not by its channels alone', () => {
      // A yellow and a green are light; a red and a blue as bright in their own channel are not.
      expect(['#ffd800', '#5fe05f', '#ffffff', '#e2231a', '#0a5ea8', '#000000'].map(inkOn)).toEqual([
        '#16181d',
        '#16181d',
        '#16181d',
        '#ffffff',
        '#ffffff',
        '#ffffff',
      ]);
    });
  });
});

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

  describe('easeOutBack', () => {
    test('overshoots on the way, then settles on 1', () => {
      expect(easeOutBack(0)).toBeCloseTo(0);
      expect(easeOutBack(0.6)).toBeGreaterThan(1);
      expect(easeOutBack(1)).toBe(1);
    });
  });
});

describe('toHundredth', () => {
  test('rounds a value a layer is set to each frame to a hundredth', () => {
    expect([0.333, 0.335, 0.999, 1].map(toHundredth)).toEqual([0.33, 0.34, 1, 1]);
  });
});
