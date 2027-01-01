import type { City } from '@raillineage/parser/city.types';
import type { CityVideos } from '@raillineage/parser/video.types';
import type { VideoSize } from '~/features/video/video.types';
import type { ThumbnailAsked } from '~/node/thumbnail/thumbnail.types';

/** A part of the picture, as fractions of its width and height from its left and top. */
export type PictureArea = { left: number; right: number; top: number; bottom: number };

/** A typeface the studio serves, by its name, at one weight. */
export type ThumbnailType = { name: string; weight: number };

/** What a thumbnail opens on: the city's network and its videos, what its address asks, its frame's size, and the page's type, which its words wait for. */
export type ThumbnailOpening = {
  network: City;
  videos: CityVideos;
  asked: ThumbnailAsked;
  size: VideoSize;
  /** The page's typefaces (`document.fonts`): the words' is loaded before the page says it is ready. */
  fonts: Pick<FontFaceSet, 'load'>;
};
