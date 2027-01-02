import { keysOf } from '@raillineage/utils/collection.utils';
import { describe, expect, test } from 'vitest';
import { CITY_PICTURES, FILE_ENDINGS, LANDING_PICTURES } from '../../../src/files/files.constants';

describe('FilesConstants', () => {
  describe('CITY_PICTURES', () => {
    test("keeps each of a city's pictures in a file of its format, as the file's ending says", () => {
      const extensions = { webp: '.webp', jpeg: '.jpg' } as const;
      expect(keysOf(CITY_PICTURES).filter(picture => !FILE_ENDINGS[picture].endsWith(extensions[CITY_PICTURES[picture].format]))).toEqual([]);
    });

    test("lists the landing's pictures first, then the social card", () => {
      expect(keysOf(CITY_PICTURES)).toEqual([...LANDING_PICTURES, 'social']);
    });
  });
});
