import { describe, expect, test } from 'vitest';
import { channelsOf, inkOn } from '../../src/color.utils';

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
