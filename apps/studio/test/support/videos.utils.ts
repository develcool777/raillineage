import type { PlanId } from '@raillineage/parser/network.types';
import type { CityVideo, CityVideos, Pronunciations } from '@raillineage/parser/video.types';

/**
 * One of a city's videos, as the parser reads its project: `test-video`, ending on the plan given, if one is, and
 * saying what it is given to over it and over its end card; its thumbnail's words the city's own.
 *
 * @param plan - The plan it ends on, by its id; `null` for its history alone.
 * @param said - What it says over the plan and over its end card; nothing unless given.
 * @returns The video.
 */
export const videoEndingOn = (plan: PlanId | null, said: Partial<Pick<CityVideo, 'narration' | 'closing'>> = {}): CityVideo => ({
  id: 'test-video',
  plan,
  narration: [],
  closing: [],
  thumbnail: { title: null, year: null, hook: null },
  youtube: null,
  ...said,
});

/**
 * A city's videos, as the studio's dev server answers them: the one given, if one is, and how the voice says the
 * names they say.
 *
 * @param video - The video; `null` for none.
 * @param pronunciations - How the voice says their names; none unless given.
 * @returns The videos.
 */
export const videosOf = (video: CityVideo | null, pronunciations: Pronunciations = {}): CityVideos => ({ videos: video ? [video] : [], pronunciations });
