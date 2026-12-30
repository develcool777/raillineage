import { describe, expect, test } from 'vitest';
import { lineColor, lineInk } from '../../../src/theme/theme.utils';

describe('ThemeUtils', () => {
  describe('lineColor', () => {
    test("gives a line's colour in both themes, for the page's colour scheme to pick", () => {
      expect(lineColor({ light: '#ff0000', dark: '#ff6666' })).toBe('light-dark(#ff0000, #ff6666)');
    });
  });

  describe('lineInk', () => {
    test("writes on a line's colour in the ink that reads on it, in each theme", () => {
      expect(lineInk({ light: '#e2231a', dark: '#f2c500' })).toBe('light-dark(#ffffff, #16181d)');
    });
  });
});
