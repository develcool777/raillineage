import { describe, expect, test } from 'vitest';
import { easeOutBack, isDrawn, toHundredth } from '../../../src/support/drawing.utils';

describe('DrawingUtils', () => {
  describe('isDrawn', () => {
    test('says a map drawn once all it was given is painted and its tiles are in, and not while either waits', () => {
      const mapThat = (loaded: boolean, tiles: boolean) => ({ loaded: () => loaded, areTilesLoaded: () => tiles });
      expect([mapThat(true, true), mapThat(false, true), mapThat(true, false)].map(isDrawn)).toEqual([true, false, false]);
    });
  });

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
