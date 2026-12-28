import { describe, expect, test } from 'vitest';
import { mapTextOf } from '../../../src/wording/mapText.utils';

describe('MapTextUtils', () => {
  describe('mapTextOf', () => {
    test('names a station on the map with the name the page shows first leading, the others after it', () => {
      const names = { name: 'D', otherNames: ['Д'] };
      expect(mapTextOf('english').names(names)).toEqual({ name: 'D', otherNames: ['Д'] });
      expect(mapTextOf('local').names(names)).toEqual({ name: 'Д', otherNames: ['D'] });
    });
  });
});
