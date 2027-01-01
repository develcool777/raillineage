import { describe, expect, test } from 'vitest';
import { countryFolderOf, fileOf, formatBoundary, listedFolders } from '../../../src/files/files.utils';
import { parseBoundary } from '../../../src/validation/boundary.schema';
import { islandOutline, squareRing, threeCities } from '../../support/factories/storedFiles.utils';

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

  describe('listedFolders', () => {
    test("names each city's folder, a country's cities in turn, in the list's order", () => {
      expect(listedFolders(threeCities())).toEqual([
        { country: 'testland', id: 'north-town' },
        { country: 'testland', id: 'south-town' },
        { country: 'south-testland', id: 'east-town' },
      ]);
      expect(listedFolders({})).toEqual([]);
    });
  });
});
