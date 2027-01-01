import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { Padding } from '@raillineage/map/transitMap.types';
import type { CityVideo, ThumbnailWords } from '@raillineage/parser/video.types';
import type { VideoSize } from '~/features/video/video.types';
import { CAPITAL_WIDTH, WORDS_SIZES, WORDS_WIDTH } from './thumbnail.constants';
import type { PictureArea } from './thumbnail.types';

/** A year written in a plan's name (`Kyiv 2070`). */
const YEAR_IN_NAME = /\b(\d{4})\b/;

/**
 * A thumbnail's words: its video's project's, each the city's own where it gives none, as with no video they all
 * are, its facts': the network's name for the title (`NetworkSummary`), and for the year the one in the plan's
 * name, or, with no plan, the year the network opened.
 *
 * @param facts - The network shown, the plan built on it if there is one.
 * @param video - The video it is of; `null` for none.
 * @returns The words: the title always, the year if there is one, the hook if its project gives one.
 */
export const wordsOf = (facts: NetworkFacts, video: CityVideo | null): ThumbnailWords => {
  const { name, networks, openedYear } = facts.summary();
  const plan = facts.plans().find(each => each.id === facts.plan);
  const opened = openedYear === null ? null : String(openedYear);
  const ownYear = plan ? (YEAR_IN_NAME.exec(plan.name)?.[1] ?? null) : opened;
  const given = video?.thumbnail;
  return {
    title: (given?.title ?? networks[0] ?? `${name} Metro`).toUpperCase(),
    year: given?.year ?? ownYear,
    hook: given?.hook ?? null,
  };
};

/**
 * The size a line of capitals is written at to fit `WORDS_WIDTH`: as large as asked, smaller for a long
 * line, never smaller than `WORDS_SIZES.smallest` (a line longer still wraps).
 *
 * @param text - The line.
 * @param largest - Its size at most, px.
 * @returns Its size, px.
 */
export const fittingSizeOf = (text: string, largest: number): number =>
  Math.max(WORDS_SIZES.smallest, Math.min(largest, Math.floor(WORDS_WIDTH / (text.length * CAPITAL_WIDTH))));

/**
 * The room the map keeps clear round what it frames, for the network to fill a part of the picture: all of
 * the picture outside that part.
 *
 * @param area - The part.
 * @param size - The picture's size, px.
 * @returns The room, px.
 */
export const roomAround = (area: PictureArea, size: VideoSize): Padding => ({
  top: area.top * size.height,
  bottom: (1 - area.bottom) * size.height,
  left: area.left * size.width,
  right: (1 - area.right) * size.width,
});
