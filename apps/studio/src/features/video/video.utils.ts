import { fadedIn } from '@raillineage/core/motion.utils';
import type { VideoPageState } from '@raillineage/core/videoPage.types';
import type { HistorySpan, PlanInfo } from '@raillineage/engine/facts.types';
import { yearOf } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import {
  END_HOLD_MS,
  FADE_MS,
  PLAN_INTRO_MS,
  SCENE_MS,
  VIDEO_PADDING_SHARES,
  VIDEO_PLAN_PACE,
  VIDEO_SPEED,
  VIDEO_SPEEDS,
  WHOLE_FIT_MS,
} from '~/features/video/video.constants';
import type {
  VideoAsked,
  VideoBeat,
  VideoCut,
  VideoFraming,
  VideoLayers,
  VideoMoment,
  VideoPadding,
  VideoPlayback,
  VideoScene,
  VideoSize,
} from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';
import { spokenSpanOf } from '~/features/video/voice/voice.utils';
import { videoPagePathOf } from '~/node/recorder/recording.utils';

/**
 * A video's script, every beat in order. It opens on where it ends, the network as the video leaves
 * it, its plan built if it plays one: close in at its heart (`FactsAt.heart`), seen as asked; then,
 * as the title shows, the camera rises to look down on the whole of it, flat, filling the frame; then
 * its history from the first change, the whole network flat, and its numbers round it, which its end
 * card comes in over. With a plan it goes on past them: the plan played from today, faster than the
 * history (`VIDEO_PLAN_PACE`); then, without a cut, its finale: the camera rises from the plan's last
 * change to the whole network with it built, lying flat as it goes, room kept for the plan's end card,
 * which comes in beside it, and stays there to the end. Either way it ends on its outro: the whole
 * network dimmed, nothing over it, where YouTube lays its end screen. A Short, which has none, opens as it does, rises to the whole network in its tall frame, and holds it there as the
 * history plays and its end card comes: no numbers, no plan.
 *
 * @param plan - The plan it plays; `null` for none.
 * @param cut - The whole video, or a Short.
 * @returns The beats.
 */
export const videoScriptOf = (plan: PlanInfo | null, cut: VideoCut): VideoBeat[] => {
  const asBuilt = (scene: VideoScene, framing: VideoFraming): VideoBeat => ({ scene, plan: null, framing, pace: 1 });
  if (cut === 'short') return [asBuilt('ready', 'closeUp'), ...(['title', 'history', 'end', 'done'] as const).map(scene => asBuilt(scene, 'timelapse'))];
  const asLeft = (scene: VideoScene, framing: VideoFraming): VideoBeat => ({ scene, plan, framing, pace: 1 });
  const story = [
    asLeft('ready', 'closeUp'),
    asLeft('title', 'opening'),
    asBuilt('history', 'playing'),
    asBuilt('overview', 'whole'),
    asBuilt('insights', 'insights'),
  ];
  if (!plan) return [...story, asBuilt('end', 'insights'), asBuilt('outro', 'whole'), asBuilt('done', 'whole')];
  const plays: VideoBeat = { scene: 'plan', plan, framing: 'playing', pace: VIDEO_PLAN_PACE };
  return [...story, plays, ...(['overview', 'end', 'outro', 'done'] as const).map(scene => asLeft(scene, 'finale'))];
};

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
 * at once; a time it was set at, a beat's start or its end, is kept whole, so it stands in that beat, or over.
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
 * How long a scene that holds the network shows, ms (`SCENE_MS`): a plan's end card until its closing's
 * last word and a hold after it (`END_HOLD_MS`), if that is longer than its own. The history and the plan
 * have none: they last as long as their play does (`videoFilmOf`).
 *
 * @param scene - The scene.
 * @param closing - What the video says over its end card: nothing, unless it ends on a plan with a closing.
 * @returns How long it shows, or `undefined` for none.
 */
export const sceneMsOf = (scene: VideoScene, closing: Narration): number | undefined => {
  const own = SCENE_MS[scene];
  const said = scene === 'end' ? spokenSpanOf(closing) : null;
  return said && own !== undefined ? Math.max(own, said.toMs + END_HOLD_MS) : own;
};

/**
 * The plan a video plays after its history: the one its address names, whatever its status, if the
 * network has it. None otherwise: a video ends on today unless asked. A network never built plays its
 * plan as its history, and none after.
 *
 * @param plans - The network's plans.
 * @param planOnly - Whether the network was never built.
 * @param asked - The plan its address names; `null` for none.
 * @returns The plan, or `null` for none.
 */
export const videoPlanOf = (plans: PlanInfo[], planOnly: boolean, asked: string | null): PlanInfo | null =>
  planOnly ? null : (plans.find(plan => plan.id === asked) ?? null);

/**
 * Where the video is, as the page tells a recorder (`VideoPageHandle`): ready only once all it waits
 * for has come, the city's outline (or the news it is missing) and its sentences' lengths, so the
 * panels' coverage is never left out of a take, nor a sentence said over a change too short for it.
 *
 * @param scene - The scene shown.
 * @param settled - Whether all it waits for has come.
 * @returns Loading, ready, playing, or over.
 */
export const pageStateOf = (scene: VideoScene, settled: boolean): VideoPageState => {
  if (scene === 'ready') return settled ? 'ready' : 'loading';
  if (scene === 'loading' || scene === 'done') return scene;
  return 'playing';
};

/**
 * How much of something shown for a while shows now: fading in at its start and out at its end.
 *
 * @param elapsed - How long since it started to show, ms.
 * @param length - How long it shows, ms, its fades included.
 * @param fadeMs - How long each fade takes.
 * @returns Its opacity, 0 to 1.
 */
export const shownFor = (elapsed: number, length: number, fadeMs: number): number => Math.min(fadedIn(elapsed, fadeMs), fadedIn(length - elapsed, fadeMs));

/**
 * How much of the minimap shows in a scene: in while the history or a plan plays, the camera close in,
 * and out as the whole network comes into view, which it has nothing to add to.
 *
 * @param scene - The scene shown.
 * @param elapsed - How long it has shown, ms.
 * @returns Its opacity, 0 to 1.
 */
const minimapShownIn = (scene: VideoScene, elapsed: number): number => {
  if (scene === 'history' || scene === 'plan') return fadedIn(elapsed, FADE_MS);
  return scene === 'overview' ? 1 - fadedIn(elapsed, FADE_MS) : 0;
};

/**
 * How much of the date card shows in a scene: in with the history, and on to the end card; out as a
 * plan's end card comes, which says all it does, or as the outro does. A Short, with no outro, ends on it.
 *
 * @param moment - The scene, how long it has shown, whether a plan is laid on the network, and the cut.
 * @returns Its opacity, 0 to 1.
 */
const dateShownIn = ({ scene, elapsed, planned, cut }: VideoMoment): number => {
  switch (scene) {
    case 'history': {
      return fadedIn(elapsed, FADE_MS);
    }
    case 'end': {
      return planned ? 1 - fadedIn(elapsed, FADE_MS) : 1;
    }
    case 'outro': {
      return planned ? 0 : 1 - fadedIn(elapsed, FADE_MS);
    }
    case 'done': {
      return planned || cut === 'full' ? 0 : 1;
    }
    case 'insights':
    case 'plan':
    case 'overview': {
      return 1;
    }
    case 'loading':
    case 'ready':
    case 'title': {
      return 0;
    }
  }
};

/**
 * How much of the date card's totals show, of the card: out as the panels come, which say them, and
 * back as a plan plays; gone with the panels' end card, staying while a plan's takes the card away. A
 * Short has no panels: they go as its end card, which says them too, comes.
 *
 * @param moment - The scene, how long it has shown, whether a plan is laid on the network, and the cut.
 * @returns Their opacity, 0 to 1.
 */
const totalsShownIn = ({ scene, elapsed, planned, cut }: VideoMoment): number => {
  if (scene === 'insights') return 1 - fadedIn(elapsed, FADE_MS);
  if (scene === 'plan') return fadedIn(elapsed, FADE_MS);
  if (planned) return 1;
  if (scene === 'end') return cut === 'short' ? 1 - fadedIn(elapsed, FADE_MS) : 0;
  return scene === 'outro' || scene === 'done' ? 0 : 1;
};

/**
 * How much of the end card shows in a scene: in at its own, out as the outro comes; a Short's stays
 * when the video is over, as it has no outro.
 *
 * @param moment - The scene, how long it has shown, and the cut.
 * @returns Its opacity, 0 to 1.
 */
const endShownIn = ({ scene, elapsed, cut }: VideoMoment): number => {
  if (scene === 'end') return fadedIn(elapsed, FADE_MS);
  if (scene === 'outro') return 1 - fadedIn(elapsed, FADE_MS);
  return scene === 'done' && cut === 'short' ? 1 : 0;
};

/**
 * How far the map is dimmed in a scene: in as the outro comes, to the video's end, so YouTube's end
 * screen stands out over it; never in a Short, which has no outro.
 *
 * @param moment - The scene, how long it has shown, and the cut.
 * @returns How dim, 0 to 1.
 */
const dimIn = ({ scene, elapsed, cut }: VideoMoment): number => {
  // It dims as the camera draws back to the whole network.
  if (scene === 'outro') return fadedIn(elapsed, WHOLE_FIT_MS);
  return scene === 'done' && cut === 'full' ? 1 : 0;
};

/**
 * How much of each piece over the map shows at a moment: the title over its scene, and the plan's
 * name as it starts to play, fading in and out; the minimap (`minimapShownIn`), and with it, while the
 * map plays tilted, the haze the far city fades into at the top of the frame; the date (`dateShownIn`) and its totals (`totalsShownIn`); a caption in as its change starts,
 * out once it goes, and never more than the date; the end card in at its scene and out as the outro
 * comes, which dims the map to the video's end (`dim`). A Short shows no minimap, its whole network in
 * view, no captions, its changes come and gone faster than one is read, and no outro: its end card
 * stays when the video is over.
 *
 * @param moment - The scene and how long it has shown, and how long since the caption came and went.
 * @returns Each piece's opacity, 0 to 1.
 */
export const videoLayersOf = (moment: VideoMoment): VideoLayers => {
  const { scene, cut, tilted, elapsed, sinceCaption, sinceCaptionGone } = moment;
  const full = cut === 'full';
  const title = scene === 'title' ? shownFor(elapsed, SCENE_MS.title ?? 0, FADE_MS) : 0;
  const planIntro = scene === 'plan' ? shownFor(elapsed, PLAN_INTRO_MS, FADE_MS) : 0;
  const minimap = full ? minimapShownIn(scene, elapsed) : 0;
  const haze = tilted ? minimap : 0;
  const date = dateShownIn(moment);
  const totals = totalsShownIn(moment);
  const captionGone = sinceCaptionGone === null ? 1 : 1 - fadedIn(sinceCaptionGone, FADE_MS);
  const caption = full ? Math.min(fadedIn(sinceCaption, FADE_MS), captionGone, date) : 0;
  return { title, planIntro, minimap, haze, date, totals, caption, end: endShownIn(moment), dim: dimIn(moment) };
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
 * Room the camera keeps clear on a video of a size, so what it frames is never under what lies over
 * the map: the date and a caption, the panels, or a plan's end card.
 *
 * @param size - The video's size.
 * @param framing - How the map is seen.
 * @returns The room at each edge, pixels.
 */
export const videoPaddingOf = (size: VideoSize, framing: VideoFraming): VideoPadding => {
  const shares = VIDEO_PADDING_SHARES[framing];
  return {
    top: Math.round(size.height * shares.top),
    bottom: Math.round(size.height * shares.bottom),
    left: Math.round(size.width * shares.left),
    right: Math.round(size.width * shares.right),
  };
};

/**
 * What a video's address asks it to show: the plan after its history (its id as written, not yet checked
 * against the network: `videoPlanOf`), in 3D unless it asks for flat (`view=2d`), at the speed it asks if
 * one offered (`VIDEO_SPEEDS`), else the video's own. A value repeated is none.
 *
 * @param query - The address's query.
 * @returns What it asks.
 */
export const videoAskedOf = (query: Record<string, unknown>): VideoAsked => ({
  plan: typeof query.plan === 'string' ? query.plan : null,
  view: query.view === '2d' ? '2d' : '3d',
  speed: VIDEO_SPEEDS.find(offered => String(offered) === query.speed) ?? VIDEO_SPEED,
});

/**
 * A video's address query, as `videoAskedOf` reads it back: the plan, flat if not 3D, and the speed if
 * not the video's own. The recorder is asked to record the video at it.
 *
 * @param asked - The plan, the view and the speed.
 * @returns The query, without its `?`; empty for none of them.
 */
export const videoQueryOf = (asked: VideoAsked): string => {
  const query = new URLSearchParams();
  if (asked.plan !== null) query.set('plan', asked.plan);
  if (asked.view === '2d') query.set('view', '2d');
  if (asked.speed !== VIDEO_SPEED) query.set('speed', String(asked.speed));
  return query.toString();
};

/**
 * A page's address with a video's query, if it has one.
 *
 * @param path - The page's path.
 * @param asked - The plan, the view and the speed.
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
 * @param asked - The plan, the view and the speed.
 * @returns Its address.
 */
export const videoAddressOf = (city: string, asked: VideoAsked): string => addressOf(videoPagePathOf(city), asked);

/**
 * A city's video setup page in the studio (`/<city>/`), set up as asked.
 *
 * @param city - The city, by its id.
 * @param asked - The plan, the view and the speed.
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
