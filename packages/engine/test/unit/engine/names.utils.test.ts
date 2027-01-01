import type { Line } from '@raillineage/parser/network.types';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { required } from '@raillineage/utils/required.utils';
import { describe, expect, test } from 'vitest';
import { lineNamesOf, namesOf } from '../../../src/engine/names.utils';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

/**
 * The tiny network's red line, changed as a test asks, as the engine reads it.
 *
 * @param changes - What is changed of it.
 * @returns The line.
 */
const redLine = (changes: Partial<Line> = {}) => {
  const network = tinyNetwork();
  network.lines[lineId('red')] = { ...required(network.lines[lineId('red')], 'red'), ...changes };
  return required(asCity(network).lines[lineId('red')], 'red');
};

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

  describe('lineNamesOf', () => {
    test('gives a line its own name, short, its names in other languages, and no full name where its own and the word for a line say it', () => {
      expect(lineNamesOf(redLine())).toEqual({ name: 'Red', fullName: null, otherNames: ['Червона лінія'] });
    });

    test("gives a line the network's full name where it has one", () => {
      expect(lineNamesOf(redLine({ fullName: 'Red Light Railway' }))).toEqual({ name: 'Red', fullName: 'Red Light Railway', otherNames: ['Червона лінія'] });
    });

    test('gives a line that stands for those drawn as it its own name as its full name, said as it is, or the full name it has', () => {
      expect(lineNamesOf(redLine({ pseudo: true })).fullName).toBe('Red');
      expect(lineNamesOf(redLine({ pseudo: true, fullName: 'Red Network' })).fullName).toBe('Red Network');
    });
  });
});
