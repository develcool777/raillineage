import type { CityBoundary } from '@raillineage/parser/boundary.types';
import { fetchBoundary } from '@raillineage/parser/served.utils';

/**
 * A city's outline, fetched for whoever asked for it, and handed over only if that is still what they
 * ask: one that comes once another city is open is dropped, as that city fetches its own.
 *
 * @param url - Where it is served: the base URL, then the parser's `servedAddressOf`.
 * @param asked - Where the outline is wanted now, as the answer comes.
 * @param take - What is done with the outline, or `null` where there is none.
 */
export const fetchAskedBoundary = async (url: string, asked: () => string | null, take: (outline: CityBoundary | null) => void): Promise<void> => {
  const outline = await fetchBoundary(url);
  if (asked() === url) take(outline);
};
