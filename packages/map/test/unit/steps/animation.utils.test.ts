import { stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { STEPPING_BASE, UNTOUCHED_BASE } from '../../../src/steps/animation.constants';
import { emptyDrawing, sameBase } from '../../../src/steps/animation.utils';

describe('StepAnimationUtils', () => {
  describe('emptyDrawing', () => {
    test('draws nothing: no track, no station, no highlight, the marks of pauses shown as they are; a new one each time, for a frame to fill', () => {
      const drawing = emptyDrawing();
      const empty = { type: 'FeatureCollection', features: [] };
      expect(drawing).toEqual({
        lines: empty,
        growing: empty,
        highlight: 0,
        marks: 1,
        heads: empty,
        reached: new Map(),
        highlighted: new Set(),
        fading: new Map(),
        outOfService: new Map(),
        since: new Map(),
        changed: new Map(),
        links: empty,
        linked: new Set(),
      });
      drawing.highlighted.add(stationId('a'));
      expect(emptyDrawing().highlighted.size).toBe(0);
    });
  });

  describe('sameBase', () => {
    test('is the same answer where the change has the same say and the lines the same blend, and only then', () => {
      expect(sameBase(STEPPING_BASE, { stepping: true, blend: null })).toBe(true);
      expect(sameBase(STEPPING_BASE, UNTOUCHED_BASE)).toBe(false);
      expect(sameBase({ stepping: true, blend: 0.4 }, { stepping: true, blend: 0.4 })).toBe(true);
      expect(sameBase({ stepping: true, blend: 0.4 }, { stepping: true, blend: 0.5 })).toBe(false);
    });
  });
});
