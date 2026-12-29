import { describe, expect, test } from 'vitest';
import { namesOf } from '../../../src/engine/names.utils';

describe('NamesUtils', () => {
  describe('namesOf', () => {
    test('gives the English name, then the others by their language code, in order', () => {
      expect(namesOf({ name: 'D', names: { uk: 'Д', de: 'D-Bahnhof' } })).toEqual({ name: 'D', otherNames: ['D-Bahnhof', 'Д'] });
    });

    test('leaves out another name that is the same as the English one, and has none for a name with no others', () => {
      expect(namesOf({ name: 'Arena', names: { uk: 'Арена', pl: 'Arena' } })).toEqual({ name: 'Arena', otherNames: ['Арена'] });
      expect(namesOf({ name: 'C', names: {} })).toEqual({ name: 'C', otherNames: [] });
    });
  });
});
