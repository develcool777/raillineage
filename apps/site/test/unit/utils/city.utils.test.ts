import { describe, expect, test } from 'vitest';
import { overviewPathOf } from '~/utils/city.utils';

describe('CityUtils', () => {
  describe('overviewPathOf', () => {
    test("publishes a city's overview under its page, with a slash", () => {
      expect(overviewPathOf('kyiv')).toBe('/kyiv/overview/');
    });
  });
});
