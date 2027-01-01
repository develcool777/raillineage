import type { CityVideo, CityVideos } from '@raillineage/parser/video.types';
import { parseArgs } from 'node:util';
import { fileIn, originOf } from '../recorder/recorder.utils.ts';
import { PAGE_ORIGINS } from '../recorder/recording.constants.ts';
import type { Thumbnail } from './thumbnail.types.ts';
import { thumbnailPagePathOf, thumbnailQueryOf } from './thumbnailPage.utils.ts';

/**
 * What the command's arguments ask for.
 *
 * @param args - The arguments after the command: the city, then its options.
 * @param cwd - The folder the command was run in, which a path given is read from.
 * @returns The thumbnail: `videos/<city>.thumbnail.jpg`, or `videos/<city>-<video>.thumbnail.jpg` of one of its videos, unless one is named; with its words, unless `--no-words`; from the studio run by `pnpm studio`.
 * @throws {Error} For no city, an option it does not know, or an origin it cannot read.
 */
export const thumbnailOf = (args: string[], cwd: string): Thumbnail => {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    allowNegative: true,
    options: {
      video: { type: 'string' },
      origin: { type: 'string' },
      out: { type: 'string' },
      words: { type: 'boolean' },
    },
  });
  const [city] = positionals;
  if (!city || positionals.length > 1) throw new Error('name one city');
  const video = values.video ?? null;
  const name = video === null ? city : `${city}-${video}`;
  return {
    city,
    video,
    origin: originOf(values.origin ?? PAGE_ORIGINS.video),
    out: fileIn(values.out, `${name}.thumbnail.jpg`, cwd),
    words: values.words !== false,
  };
};

/**
 * The video a thumbnail is of, among its city's, refused before its page is asked to draw it, which would draw
 * the network today for one it does not have (`videoNamedOf`).
 *
 * @param videos - The city's videos.
 * @param asked - One of them, by its id; `null` for none, the network today.
 * @returns The video, or `null` for none.
 * @throws {Error} For a video the city does not have, saying which it has.
 */
export const thumbnailVideoOf = (videos: CityVideos, asked: string | null): CityVideo | null => {
  if (asked === null) return null;
  const video = videos.videos.find(each => each.id === asked);
  if (video) return video;
  const which = videos.videos.length > 0 ? `its videos are ${videos.videos.map(each => each.id).join(', ')}` : 'it has none';
  throw new Error(`no video ${asked} here: ${which}`);
};

/**
 * The address of a thumbnail's page in the studio, asking it for the thumbnail's video and words.
 *
 * @param thumbnail - The thumbnail.
 * @returns The address (`http://localhost:5181/kyiv/thumbnail?video=kyiv-2070`).
 */
export const thumbnailAddressOf = (thumbnail: Thumbnail): string => {
  const url = new URL(thumbnailPagePathOf(thumbnail.city), thumbnail.origin);
  url.search = thumbnailQueryOf(thumbnail);
  return url.href;
};
