import { describe, expect, test } from 'vitest';
import { namesLed, namesOf } from '../../../src/engine/names.utils';

describe('namesOf', () => {
  test('gives the English name, then the others by their language code, in order', () => {
    expect(namesOf({ name: 'D', names: { uk: 'Д', de: 'D-Bahnhof' } })).toEqual({ name: 'D', otherNames: ['D-Bahnhof', 'Д'] });
  });

  test('leaves out another name that is the same as the English one, and has none for a name with no others', () => {
    expect(namesOf({ name: 'Arena', names: { uk: 'Арена', pl: 'Arena' } })).toEqual({ name: 'Arena', otherNames: ['Арена'] });
    expect(namesOf({ name: 'C' })).toEqual({ name: 'C', otherNames: [] });
  });
});

describe('namesLed', () => {
  test('keeps English first, or puts the first other name first and English last', () => {
    const names = { name: 'D', otherNames: ['D-Bahnhof', 'Д'] };
    expect(namesLed(names, 'english')).toEqual(names);
    expect(namesLed(names, 'local')).toEqual({ name: 'D-Bahnhof', otherNames: ['Д', 'D'] });
  });

  test('reads a name with no others the same either way', () => {
    expect(namesLed({ name: 'C', otherNames: [] }, 'local')).toEqual({ name: 'C', otherNames: [] });
  });
});
