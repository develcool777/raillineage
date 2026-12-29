import { describe, expect, test } from 'vitest';
import { lineColorOf } from '../../../src/engine/lineColor.utils';

describe('LineColorUtils', () => {
  describe('lineColorOf', () => {
    test('gives a line its own colour on light backgrounds and its dark one on dark backgrounds', () => {
      expect(lineColorOf({ color: '#000000', darkColor: '#ffffff' })).toEqual({ light: '#000000', dark: '#ffffff' });
    });
  });
});
