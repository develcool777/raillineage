import { describe, expect, test } from 'vitest';
import { countryFolderOf, fileOf, formatBoundary, formatCityIndex } from '../../../src/files/files.utils';
import { parseBoundary } from '../../../src/validation/boundary.schema';
import { parseCityIndex } from '../../../src/validation/cities.schema';
import { islandOutline, squareRing, twoCities } from '../../support/factories/storedFiles.utils';

describe('FilesUtils', () => {
  describe('countryFolderOf', () => {
    test("names a country's folder after it, lower case, hyphenated", () => {
      expect([countryFolderOf('Testland'), countryFolderOf('North Testland')]).toEqual(['testland', 'north-testland']);
    });
  });

  describe('fileOf', () => {
    test("keeps each of a city's files in its own folder, in its country's, named after the city", () => {
      const city = { country: 'north-testland', id: 'north-town' };
      expect((['network', 'boundary', 'story', 'dark', 'light', 'social'] as const).map(file => fileOf(city, file))).toEqual([
        'north-testland/north-town/north-town.json',
        'north-testland/north-town/north-town.boundary.json',
        'north-testland/north-town/north-town.story.json',
        'north-testland/north-town/north-town.dark.webp',
        'north-testland/north-town/north-town.light.webp',
        'north-testland/north-town/north-town.social.jpg',
      ]);
    });
  });

  describe('formatBoundary', () => {
    test('writes a ring to a line, and reads back as it was', () => {
      const text = formatBoundary(islandOutline());
      expect(parseBoundary(JSON.parse(text))).toEqual(islandOutline());
      expect(text.split('\n').slice(0, 6)).toEqual([
        '{',
        '  "name": "Test",',
        '  "source": "© OpenStreetMap contributors, relation 42",',
        '  "polygons": [',
        '    [',
        `      ${JSON.stringify(squareRing(0, 0, 10))},`,
      ]);
      expect(text.endsWith('  ]\n}\n')).toBe(true);
    });
  });

  describe('formatCityIndex', () => {
    test('writes a city to a line, in the order given, and reads back as it was', () => {
      const index = twoCities();
      const text = formatCityIndex(index);
      expect(parseCityIndex(JSON.parse(text))).toEqual(index);
      expect(text.split('\n')).toEqual([
        '{',
        `  "north-town": ${JSON.stringify(index['north-town'])},`,
        `  "south-town": ${JSON.stringify(index['south-town'])}`,
        '}',
        '',
      ]);
    });
  });
});
