import { describe, expect, test } from 'vitest';
import { namesLed } from '../../../src/wording/names.utils';

describe('NamesUtils', () => {
  describe('namesLed', () => {
    test('keeps English first, or puts the first other name first and English last', () => {
      const names = { name: 'D', otherNames: ['D-Bahnhof', 'Д'] };
      expect(namesLed(names, 'english')).toEqual(names);
      expect(namesLed(names, 'local')).toEqual({ name: 'D-Bahnhof', otherNames: ['Д', 'D'] });
    });

    test('reads a name with no others the same either way', () => {
      expect(namesLed({ name: 'C', otherNames: [] }, 'local')).toEqual({ name: 'C', otherNames: [] });
    });

    test('keeps whatever else the named thing is', () => {
      expect(namesLed({ id: 'red', name: 'Red', otherNames: ['Червона'] }, 'local')).toEqual({ id: 'red', name: 'Червона', otherNames: ['Red'] });
    });
  });
});
