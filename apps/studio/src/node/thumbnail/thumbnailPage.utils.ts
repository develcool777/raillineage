/**
 * What the thumbnail's page and its command both say of it, taking nothing of Node's, so the page reads it
 * too: where it is, and what its address asks it to draw.
 */
import type { ThumbnailAsked } from './thumbnail.types.ts';

/**
 * Where a city's thumbnail is in the studio: the page its command takes the picture of.
 *
 * @param city - The city, by its id.
 * @returns Its path (`/kyiv/thumbnail`).
 */
export const thumbnailPagePathOf = (city: string): string => `/${encodeURIComponent(city)}/thumbnail`;

/**
 * A thumbnail's address query, as `thumbnailAskedOf` reads it back: the video it is of, if it is of one, and
 * `words=0` for the map alone.
 *
 * @param asked - The video, and whether its words are laid over the map.
 * @returns The query, without its `?`; empty for the network today, with its words.
 */
export const thumbnailQueryOf = (asked: ThumbnailAsked): string => {
  const query = new URLSearchParams();
  if (asked.video !== null) query.set('video', asked.video);
  if (!asked.words) query.set('words', '0');
  return query.toString();
};

/**
 * What a thumbnail's address asks its page to draw, as `thumbnailQueryOf` writes it: one of the city's
 * videos, or none; its words, unless `words=0`.
 *
 * @param query - The address's query, as the router reads it.
 * @returns What it asks for.
 */
export const thumbnailAskedOf = (query: Record<string, unknown>): ThumbnailAsked => ({
  video: typeof query.video === 'string' ? query.video : null,
  words: query.words !== '0',
});
