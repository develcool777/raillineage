import { describe, expect, test } from 'vitest';
import { fetchAskedBoundary } from '../../../src/cities/outline.utils';

describe('OutlineUtils', () => {
  describe('fetchAskedBoundary', () => {
    const outline = { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [] } };
    const url = `data:application/json,${encodeURIComponent(JSON.stringify(outline))}`;

    /**
     * What a store does with an outline, kept to look at.
     *
     * @returns What was taken, and how to take one.
     */
    const taker = () => {
      const taken: unknown[] = [];
      return {
        taken,
        take: (answer: unknown) => {
          taken.push(answer);
        },
      };
    };

    test('hands over the outline while it is still the one asked for, and says so of none', async () => {
      const { taken, take } = taker();
      await fetchAskedBoundary(url, () => url, take);
      await fetchAskedBoundary('data:application/json,nothing', () => 'data:application/json,nothing', take);
      expect(taken).toEqual([outline, null]);
    });

    test('drops an answer once another is asked for, or none is', async () => {
      const { taken, take } = taker();
      await fetchAskedBoundary(url, () => 'elsewhere', take);
      await fetchAskedBoundary(url, () => null, take);
      expect(taken).toEqual([]);
    });
  });
});
