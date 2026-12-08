import { describe, expect, test } from 'vitest';
import { localNames, namedLabel } from '../../../src/layers/label.utils';
import { PALETTES } from '../../../src/layers/theme.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { labelSections, mapColor, sectionLooks } from '../../support/label.utils';

describe('LabelUtils', () => {
  describe('localNames', () => {
    test('writes the other names one to a line, and none for a name with no others', () => {
      expect(localNames({ name: 'D', otherNames: ['D-Bahnhof', 'Д'] })).toBe('D-Bahnhof\nД');
      expect(localNames({ name: 'C', otherNames: [] })).toBe('');
    });
  });

  describe('namedLabel', () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);

    test('writes the name, then the other names under it smaller, in the italic and a softer colour', () => {
      const label = namedLabel(fake.map, PALETTES.light, ['get', 'name']);
      expect(sectionLooks(labelSections(label, { name: 'A', local: 'Á' }))).toEqual([
        ['A', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.localLabel)],
      ]);
      expect(sectionLooks(labelSections(label, { name: 'A', local: '' }))).toEqual([['A', '', 1, '']]);
    });

    test('writes a note under the other names, quieter still, and nothing for an empty one', () => {
      const label = namedLabel(fake.map, PALETTES.dark, ['get', 'name'], ['get', 'note']);
      expect(sectionLooks(labelSections(label, { name: 'A', local: 'Á', note: 'opened' }))).toEqual([
        ['A', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.dark.localLabel)],
        ['\nopened', '', 0.8, mapColor(PALETTES.dark.basemapText)],
      ]);
      expect(sectionLooks(labelSections(label, { name: 'A', local: '', note: '' }))).toEqual([['A', '', 1, '']]);
    });
  });
});
