import { mapTextOf } from '@raillineage/core/mapText.utils';
import type { NameLead } from '@raillineage/core/names.types';
import type { MapText } from '@raillineage/map/transitMap.types';
import { INSIGHTS_CLEAR_CQW } from '~/features/video/insights/insights.constants';
import type { VideoCut, VideoFraming, VideoPadding, VideoScene } from '~/features/video/video.types';

/**
 * Which name leads in a video, a station's, a line's or a plan's, on its map, in its captions, its
 * panels and its plan cards: the city's own, as its people say it, English under it.
 */
export const VIDEO_NAME_LEAD: NameLead = 'local';

/** The words a video's map draws, said by core: each station by its own name first (`VIDEO_NAME_LEAD`). */
export const VIDEO_MAP_TEXT: MapText = mapTextOf(VIDEO_NAME_LEAD);

/** How fast the history plays unless its address asks otherwise (`speed`): a little slower than the explorer's does at first, each change given time to be read. */
export const VIDEO_SPEED = 1.5;

/**
 * How much faster than its history a plan plays, the speed asked times this: a plan's lines are long
 * and many, and every station on them new, so ridden at the history's pace it would outlast it.
 */
export const VIDEO_PLAN_PACE = 4 / 3;

/**
 * How long a Short's history plays, seconds: as fast as fits it in (`videoFilmOf`), never slower than
 * a video's own. With its title before it and its end card after, a Short is under a minute.
 */
export const SHORT_HISTORY_SECONDS = 45;

/** The speeds a video can be asked to play at (`?speed=`), its setup page's choices. */
export const VIDEO_SPEEDS: readonly number[] = [1, 1.25, 1.5, 2];

/** How long the scenes that move on by themselves show, ms; the history and the plan end when their playback does. */
export const SCENE_MS: Partial<Record<VideoScene, number>> = {
  // The camera rises from street level to look down on the whole network (`OPENING_REVEAL_MS`), and it holds.
  title: 6000,
  // The camera draws back to the panels' room, they come in round it, and hold.
  insights: 10_000,
  // After the history, the camera lies flat and draws back (`WHOLE_FIT_MS`), and the whole network holds
  // for three seconds; after a plan, it rises to it slowly, lying flat as it goes (`FINALE_RISE_MS`).
  overview: 5000,
  // Long enough to read: a plan's card says what it changes; longer while its closing is said over it, and held after (`sceneMsOf`).
  end: 8000,
  // Room for YouTube's end screen, which shows over a video's last 5 to 20 seconds: the whole network
  // alone, dimmed and drifting, nothing else over it.
  outro: 10_000,
};

/**
 * How long a plan's end card holds after its closing's last word, ms: its figures landed and its chord
 * ringing out, nothing moving but the camera's drift, a summary to read before the outro takes it.
 */
export const END_HOLD_MS = 5000;

/** How long the camera takes, as the title shows, to rise from street level at the network's heart to look down on the whole of it, ms. */
export const OPENING_REVEAL_MS = 5000;

/** How long the plan's name shows over the map as it starts to play, ms, its fades included. */
export const PLAN_INTRO_MS = 6000;

/** How long the camera takes to draw back to the whole network, ms. */
export const WHOLE_FIT_MS = 2000;

/**
 * How long the camera takes, as a plan's last change is drawn, to rise from where it is to look down on
 * the whole network, flat, ms: one slow move, the city opening out under it as it lies flat.
 */
export const FINALE_RISE_MS = 4500;

/** How dark the outro leaves the map, 0 to 1: the network still there, under YouTube's end screen. */
export const OUTRO_DIM = 0.55;

/** How long anything takes to fade in or out, ms. */
export const FADE_MS = 600;

/** How far the minimap stands from the top of the frame, in `cqmin`, hundredths of the frame's shorter side. */
export const MINIMAP_TOP_CQMIN = 4;

/** How tall the minimap is, in `cqmin`. */
export const MINIMAP_HEIGHT_CQMIN = 22;

/** How far a plan's name stands from the top of the frame, in `cqmin`: under the minimap, clear of it. */
export const PLAN_INTRO_TOP_CQMIN = MINIMAP_TOP_CQMIN + MINIMAP_HEIGHT_CQMIN + 2;

/** How wide a plan's end card is, in `cqw`, hundredths of the frame's width: as it is laid out, and what the map keeps clear of. */
export const PLAN_END_CQW = 30;

/** How far the network keeps from the edge beside a plan's end card, in `cqw`: the card, the margin it stands at and some room. */
const PLAN_END_CLEAR_CQW = PLAN_END_CQW + 7;

/** Room kept clear at the map's edges as the video opens: nothing over the map but the title, over its middle. */
const OPENING_PADDING_SHARES = { top: 0.06, bottom: 0.06, left: 0.06, right: 0.06 };

/** Room kept clear at the map's edges while it plays, or shows the whole network: the date at the top, the caption at the bottom. */
const OPEN_MAP_PADDING_SHARES = { top: 0.16, bottom: 0.26, left: 0.08, right: 0.08 };

/**
 * Room kept clear at the map's edges, as shares of its size, for what lies over it. With the panels,
 * them down either side and the end card along the foot; with a plan's end card, that down one side,
 * the network given all the rest.
 */
export const VIDEO_PADDING_SHARES: Record<VideoFraming, VideoPadding> = {
  // Nothing over the map but the title, over its middle: the network as large as the frame takes it.
  opening: OPENING_PADDING_SHARES,
  // Nothing over the map: the camera looks at one station, framing nothing.
  closeUp: OPENING_PADDING_SHARES,
  playing: OPEN_MAP_PADDING_SHARES,
  whole: OPEN_MAP_PADDING_SHARES,
  insights: { top: 0.08, bottom: 0.22, left: INSIGHTS_CLEAR_CQW / 100, right: INSIGHTS_CLEAR_CQW / 100 },
  finale: { top: 0.06, bottom: 0.06, left: PLAN_END_CLEAR_CQW / 100, right: 0.05 },
  // A tall frame: the year at the top right, the end card along the foot.
  timelapse: { top: 0.14, bottom: 0.14, left: 0.06, right: 0.06 },
};

/** How far the end card keeps from each side, in `cqw`: clear of the panels beside it, or, in a Short, which has none, of the edge. */
export const END_CLEAR_CQW: Record<VideoCut, number> = { full: INSIGHTS_CLEAR_CQW, short: 6 };
