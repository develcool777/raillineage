import { describe, expect, test } from 'vitest';
import { goneLabel, othersOf, namedLabel, stationLabel, struckThrough } from '../../../src/layers/label.utils';
import { FALLBACK_FONT, PALETTES } from '../../../src/layers/theme.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { labelSections, mapColor, sectionLooks } from '../../support/label.utils';

describe('LabelUtils', () => {
  describe('othersOf', () => {
    test('writes the other names one to a line, and none for a name with no others', () => {
      expect(othersOf({ name: 'D', otherNames: ['D-Bahnhof', 'Д'] })).toBe('D-Bahnhof\nД');
      expect(othersOf({ name: 'C', otherNames: [] })).toBe('');
    });
  });

  describe('namedLabel', () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);

    test('writes the name, then the other names under it smaller, in the italic and a softer colour', () => {
      const label = namedLabel(fake.map, PALETTES.light, ['get', 'name']);
      expect(sectionLooks(labelSections(label, { name: 'A', others: 'Á' }))).toEqual([
        ['A', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.otherNamesLabel)],
      ]);
      expect(sectionLooks(labelSections(label, { name: 'A', others: '' }))).toEqual([['A', '', 1, '']]);
    });
  });

  describe('struckThrough', () => {
    test('strikes each letter once, an accent written apart from its letter struck with it', () => {
      expect(struckThrough('Old')).toBe('O\u{336}l\u{336}d\u{336}');
      expect(struckThrough('Ke\u{301}r')).toBe('K\u{336}e\u{301}\u{336}r\u{336}');
    });
  });

  describe('stationLabel', () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);

    test('writes what a station is under its names, smaller, in the colour of a closure for a spell; one gone for good all grey', () => {
      const station = { name: 'A', others: 'Á', status: 'closed until August 2006' };
      const unrenamed = { ...station, formerName: '' };
      expect(sectionLooks(labelSections(stationLabel(fake.map, PALETTES.light), unrenamed))).toEqual([
        ['A', FALLBACK_FONT.join(','), 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.otherNamesLabel)],
        ['\nclosed until August 2006', '', 0.8, mapColor(PALETTES.light.changes.stationSuspend)],
      ]);
      expect(sectionLooks(labelSections(goneLabel(fake.map, PALETTES.dark), { ...station, status: 'closed 1973' }))).toEqual([
        ['A', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.dark.gone)],
        ['\nclosed 1973', '', 0.8, mapColor(PALETTES.dark.gone)],
      ]);
      expect(sectionLooks(labelSections(stationLabel(fake.map, PALETTES.light), { ...unrenamed, others: '', status: '' }))).toEqual([
        ['A', FALLBACK_FONT.join(','), 1, ''],
      ]);
    });
  });
});
