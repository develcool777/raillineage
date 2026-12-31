import type { PlayClock } from '@raillineage/core/clock.types';
import { clockAt } from '@raillineage/core/clock.utils';
import { fadedIn } from '@raillineage/core/motion.utils';
import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { HistorySpan, PlanInfo } from '@raillineage/engine/facts.types';
import type { MapProps, PlaySeen, ViewMode } from '@raillineage/map/transitMap.types';
import { playSecondsOf } from '@raillineage/map/transitMap.utils';
import { yearOf } from '@raillineage/utils/date.utils';
import { videoPagePathOf } from '@raillineage/video/recording.utils';
import type { VideoPageState } from '@raillineage/video/videoPage.types';
import {
  END_HOLD_MS,
  FADE_MS,
  FINALE_RISE_MS,
  PLAN_INTRO_MS,
  SCENE_MS,
  SHORT_HISTORY_SECONDS,
  VIDEO_MAP_TEXT,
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
  VideoMapInput,
  VideoMoment,
  VideoOpening,
  VideoPadding,
  VideoScene,
  VideoSize,
} from '~/features/video/video.types';
import type { Narration } from '~/features/video/voice/voice.types';
import { spokenSpanOf } from '~/features/video/voice/voice.utils';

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
 * How the map is seen in a beat, and how its camera follows what plays: as asked close in at the
 * network's heart and following what plays, flat for anything else, the whole network in view; the
 * camera going to every change, but in a timelapse, which holds the whole network as it plays; never
 * standing still, drifting round what it looks at while nothing else moves it; framing clear of what
 * lies over the map (`videoPaddingOf`).
 *
 * @param framing - How the beat frames the map.
 * @param asked - How the video was asked to be seen.
 * @param size - The video's size.
 * @returns The view, the camera, its drift and the room it keeps.
 */
const framedSeenOf = (framing: VideoFraming, asked: ViewMode, size: VideoSize): Pick<MapProps, 'viewMode' | 'camera' | 'drift' | 'padding'> => ({
  viewMode: framing === 'playing' || framing === 'closeUp' ? asked : '2d',
  camera: framing === 'timelapse' ? 'free' : 'follow',
  drift: true,
  padding: videoPaddingOf(size, framing),
});

/**
 * How the map sees a beat's play, for how long it lasts (`playSecondsOf`): as the beat frames it
 * (`framedSeenOf`), from where the beat before it left the camera, framing the whole network that beat
 * showed, with the video's plan laid on it or as built, as it framed it.
 *
 * @param script - The video's beats.
 * @param place - The beat's place among them.
 * @param networks - The network as built, and with the video's plan laid on it: `built` and `planned`, each `null` until made.
 * @param asked - How the video was asked to be seen, and its size.
 * @returns How the play is seen; `null` for the first beat, a place outside the script, or a network not made.
 */
export const playSeenOf = (
  script: readonly VideoBeat[],
  place: number,
  networks: { built: NetworkFacts | null; planned: NetworkFacts | null },
  asked: Pick<VideoOpening, 'viewMode' | 'size'>,
): PlaySeen | null => {
  const [before, beat] = [script[place - 1], script[place]];
  const shown = before?.plan ? networks.planned : networks.built;
  if (!before || !beat || !shown) return null;
  return {
    ...framedSeenOf(beat.framing, asked.viewMode, asked.size),
    size: asked.size,
    opening: { bounds: shown.extent, padding: videoPaddingOf(asked.size, before.framing) },
  };
};

/**
 * How long the camera takes to frame the whole network as a beat starts, ms, or `null` where it stays: a
 * beat framed as the one before it already has it framed, so its camera goes on as it was (in a plan's
 * finale, the network beside the plan's end card); the finale rises to it slowly (`FINALE_RISE_MS`), any other draws back to it
 * (`WHOLE_FIT_MS`). Only the beats that look at the whole network frame it: the panels, the overview, the end
 * card and the outro.
 *
 * @param script - The video's beats.
 * @param place - The beat starting, by its place in them.
 * @returns How long the move takes, or `null` for none.
 */
export const wholeFitMsOf = (script: readonly VideoBeat[], place: number): number | null => {
  const beat = script[place];
  const looksAtWhole = beat?.scene === 'insights' || beat?.scene === 'overview' || beat?.scene === 'end' || beat?.scene === 'outro';
  if (!beat || !looksAtWhole || script[place - 1]?.framing === beat.framing) return null;
  return beat.framing === 'finale' ? FINALE_RISE_MS : WHOLE_FIT_MS;
};

/**
 * How fast a video's history plays: as asked; in a Short (`videoCutOf`), as fast as fits it in
 * `SHORT_HISTORY_SECONDS` (the map's length for it at 1×, as its beat sees it: `playSeenOf`,
 * `playSecondsOf`), never slower than a video's own.
 *
 * @param script - The video's beats.
 * @param asked - The speed and the view its address asks, and the video's size.
 * @param facts - The network.
 * @returns The speed.
 */
export const historySpeedOf = (script: readonly VideoBeat[], asked: Pick<VideoOpening, 'speed' | 'viewMode' | 'size'>, facts: NetworkFacts): number => {
  const history = script.findIndex(beat => beat.scene === 'history');
  const seen = videoCutOf(asked.size) === 'short' ? playSeenOf(script, history, { built: facts, planned: null }, asked) : null;
  return seen ? Math.max(VIDEO_SPEED, playSecondsOf(facts, seen) / SHORT_HISTORY_SECONDS) : asked.speed;
};

/**
 * How long a scene that moves on by itself shows, ms (`SCENE_MS`): a plan's end card until its closing's
 * last word and a hold after it (`END_HOLD_MS`), if that is longer than its own. The history and the plan
 * have none: they end when their play does, as the clock plays it to its end, not the time.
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
 * Where a scene stands the video's clock as it starts, on the network it shows: ready, at that network's
 * end, which the title rises over; the history and a plan played from their start. Any other scene shows
 * the network of the one before it, and leaves the clock where that one left it: a play at its end.
 *
 * @param scene - The scene starting.
 * @param shown - The network it shows.
 * @returns The clock; `null` for where it is.
 */
export const sceneClockOf = (scene: VideoScene, shown: NetworkFacts): PlayClock | null => {
  if (scene === 'ready') return clockAt(shown, shown.playheads.end());
  if (scene === 'history' || scene === 'plan') return clockAt(shown, shown.playheads.start(), true);
  return null;
};

/**
 * Whether a scene has shown as long as it shows (`sceneMsOf`).
 *
 * @param scene - The scene shown.
 * @param elapsed - How long it has shown, ms.
 * @param closing - What the video says over its end card.
 * @returns Whether its time is up.
 */
export const sceneEnded = (scene: VideoScene, elapsed: number, closing: Narration): boolean => {
  const length = sceneMsOf(scene, closing);
  return length !== undefined && elapsed >= length;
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
 * The coverage a video draws on its map in a beat, once the city's outline is in: with the panels round
 * it, the city's; in a plan's finale, today's, and what the plan gains on it spreading over it as the
 * camera rises to the whole network, so the end card's figures are the map's (`planGainOf`); none while
 * anything plays.
 *
 * @param framing - How the beat frames the map.
 * @returns The coverage asked for, or `null` for none.
 */
const coverageShownIn = (framing: VideoFraming): MapProps['overlay'] => {
  if (framing === 'insights') return { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES };
  return framing === 'finale' ? { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true } : null;
};

/**
 * What the map shows in a video: the network, dark, at the beat's pace, without the basemap's street
 * names, each station by its own name in the city's language first, a plan's track bold wherever one is built; seen as the
 * beat frames it (`framedSeenOf`), and with the panels round it, or after a plan, the city's
 * coverage drawn within its outline (`coverageShownIn`). The camera goes to every change as the explorer's does (`CHANGE_PLAYS`).
 * In a Short's tall frame the camera is free: it holds the whole network as it plays.
 *
 * @param input - The network shown, the frame's size, how it was asked to be seen, the beat's framing, the outline.
 * @returns The map's props.
 */
export const videoMapPropsOf = (input: VideoMapInput): Pick<MapProps, 'facts' | 'text' | 'time'> & Partial<MapProps> => ({
  facts: input.facts,
  text: VIDEO_MAP_TEXT,
  time: input.time,
  theme: 'dark',
  ...framedSeenOf(input.framing, input.viewMode, input.size),
  overlay: input.boundary ? coverageShownIn(input.framing) : null,
  boundary: input.boundary,
  speed: input.speed,
  streetLabels: false,
  boldPlans: true,
});

/**
 * The site's address as a video says it: without its scheme or its last slash.
 *
 * @param url - The address (`https://example.org/`).
 * @returns As written (`example.org`).
 */
export const spokenAddress = (url: string): string => url.replace(/^https?:\/\//, '').replace(/\/$/, '');
