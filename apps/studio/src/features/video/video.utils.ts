import type { VideoPageState } from '@raillineage/core/videoPage.types';
import type { HistorySpan, PlanInfo } from '@raillineage/engine/facts.types';
import type { PlanId } from '@raillineage/parser/network.types';
import type { CityVideo, CityVideos } from '@raillineage/parser/video.types';
import { yearOf } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { VIDEO_SPEED, VIDEO_SPEEDS } from '~/features/video/video.constants';
import type { VideoAsked, VideoCut, VideoPlayback, VideoSize } from '~/features/video/video.types';
import { videoPagePathOf } from '~/node/recorder/recording.utils';

/**
 * Which video a frame is for: a tall one is a Short's, as YouTube shows them; any other the whole video's.
 *
 * @param size - The video's size.
 * @returns The cut.
 */
export const videoCutOf = (size: VideoSize): VideoCut => (size.height > size.width ? 'short' : 'full');

/**
 * A video's time, seconds into it: where it stood when its playback was last set, as it was set, and, playing,
 * as far on again as the page's clock has moved since, to the microsecond, held to its length. The page's
 * clock is a sum of its frames' times, which reads a hair either side of a shot's end by how they were added,
 * so how far it has moved is read the same however it got there, a frame at a time as a recorder moves it, or
 * at once; a time it was set at, a shot's start or its end, is kept whole, so it stands in that shot, or over.
 *
 * @param now - The page's clock, ms.
 * @param playback - How it plays on the clock; `null` before it is started.
 * @param length - How long it lasts, seconds.
 * @returns Seconds: none before it is started.
 */
export const videoSecondsOf = (now: number, playback: VideoPlayback | null, length: number): number => {
  if (!playback) return 0;
  const played = playback.playing ? Math.round((now - playback.since) * 1000) / 1_000_000 : 0;
  return clamp(playback.seconds + played, 0, length);
};

/**
 * A time within this share of a frame of one's start is at it: a video reads its time to the microsecond, a
 * hair either side of the exact time a frame is at.
 */
const FRAME_TOLERANCE = 1e-3;

/**
 * The frame of a recording a time of the video is: frame n is its time n / fps, as the recorder takes them,
 * the first at its start.
 *
 * @param seconds - Seconds into the video.
 * @param fps - The recording's frames a second.
 * @returns The frame, from 0.
 */
export const frameAt = (seconds: number, fps: number): number => Math.max(0, Math.floor(seconds * fps + FRAME_TOLERANCE));

/**
 * The time of the video a frame of its recording is (`frameAt`).
 *
 * @param frame - The frame, from 0.
 * @param fps - The recording's frames a second.
 * @returns Seconds into the video.
 */
export const frameSecondsOf = (frame: number, fps: number): number => frame / fps;

/**
 * The plan a video plays after its history: the one its project names, whatever its status. None otherwise: a
 * video ends on today unless its project names one. A network never built plays its plan as its history, and
 * none after.
 *
 * @param plans - The network's plans.
 * @param planOnly - Whether the network was never built.
 * @param named - The plan its project names; `null` for none.
 * @returns The plan, or `null` for none.
 */
export const videoPlanOf = (plans: PlanInfo[], planOnly: boolean, named: PlanId | null): PlanInfo | null =>
  planOnly ? null : (plans.find(plan => plan.id === named) ?? null);

/**
 * The video an address names, of its city's: the one with its id. None for an id none of them has, nor for none
 * named: the history then plays alone.
 *
 * @param videos - The city's videos.
 * @param named - The id its address names (`VideoAsked.video`); `null` for none.
 * @returns The video, or `null` for none.
 */
export const videoNamedOf = (videos: CityVideos, named: string | null): CityVideo | null => videos.videos.find(video => video.id === named) ?? null;

/**
 * Where the video is, as the page tells a recorder (`VideoPageHandle`): loading until it is composed and
 * its map is ready; then, until started, ready only once all it waits for has come, the city's outline (or
 * the news it is missing) and its sentences' lengths, so the panels' coverage is never left out of a take,
 * nor a sentence said over a change too short for it; started, playing, and over at its end.
 *
 * @param video - Whether it is composed and its map ready, whether it is started, whether it stands at its end, and whether all it waits for has come.
 * @returns Loading, ready, playing, or over.
 */
export const pageStateOf = (video: { loaded: boolean; started: boolean; over: boolean; settled: boolean }): VideoPageState => {
  if (!video.loaded) return 'loading';
  if (!video.started) return video.settled ? 'ready' : 'loading';
  return video.over ? 'done' : 'playing';
};

/**
 * The years a history spans, for its title: from the year it opened to its last change's.
 *
 * @param span - The days it spans (`NetworkFacts.span`); `null` for a network never built.
 * @returns "1960 – 2023", the one year for a history of one, or nothing for none.
 */
export const historySpan = (span: HistorySpan | null): string => {
  if (span === null) return '';
  const [first, last] = [yearOf(span.from), yearOf(span.to)];
  return first === last ? String(first) : `${first} – ${last}`;
};

/**
 * What a video's address asks it to show: which of its city's videos (its id as written, not yet found among
 * them: `videoNamedOf`), in 3D unless it asks for flat (`view=2d`), at the speed it asks if one offered
 * (`VIDEO_SPEEDS`), else the video's own. A value repeated is none.
 *
 * @param query - The address's query.
 * @returns What it asks.
 */
export const videoAskedOf = (query: Record<string, unknown>): VideoAsked => ({
  video: typeof query.video === 'string' ? query.video : null,
  view: query.view === '2d' ? '2d' : '3d',
  speed: VIDEO_SPEEDS.find(offered => String(offered) === query.speed) ?? VIDEO_SPEED,
});

/**
 * A video's address query, as `videoAskedOf` reads it back: the video, flat if not 3D, and the speed if
 * not the video's own. The recorder is asked to record the video at it.
 *
 * @param asked - The video, the view and the speed.
 * @returns The query, without its `?`; empty for none of them.
 */
export const videoQueryOf = (asked: VideoAsked): string => {
  const query = new URLSearchParams();
  if (asked.video !== null) query.set('video', asked.video);
  if (asked.view === '2d') query.set('view', '2d');
  if (asked.speed !== VIDEO_SPEED) query.set('speed', String(asked.speed));
  return query.toString();
};

/**
 * A page's address with a video's query, if it has one.
 *
 * @param path - The page's path.
 * @param asked - The video, the view and the speed.
 * @returns The address.
 */
const addressOf = (path: string, asked: VideoAsked): string => {
  const query = videoQueryOf(asked);
  return query ? `${path}?${query}` : path;
};

/**
 * A city's video as it is recorded (`videoPagePathOf`), as asked to show: what the recorder records,
 * and its setup page frames.
 *
 * @param city - The city, by its id.
 * @param asked - The video, the view and the speed.
 * @returns Its address.
 */
export const videoAddressOf = (city: string, asked: VideoAsked): string => addressOf(videoPagePathOf(city), asked);

/**
 * A city's video setup page in the studio (`/<city>/`), set up as asked.
 *
 * @param city - The city, by its id.
 * @param asked - The video, the view and the speed.
 * @returns Its address.
 */
export const videoSetupAddressOf = (city: string, asked: VideoAsked): string => addressOf(`/${encodeURIComponent(city)}/`, asked);

/**
 * The site's address as a video says it: without its scheme or its last slash.
 *
 * @param url - The address (`https://example.org/`).
 * @returns As written (`example.org`).
 */
export const spokenAddress = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
