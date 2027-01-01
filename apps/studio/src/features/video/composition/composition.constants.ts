import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import type { OverlayRequest } from '@raillineage/map/transitMap.types';
import type { CarriedPiece, PieceMotion, VideoFraming } from '~/features/video/composition/composition.types';
import { INSIGHTS_CLEAR_CQW } from '~/features/video/insights/insights.constants';
import { FADE_MS, PLAN_END_CQW } from '~/features/video/video.constants';

/** How long the title shows, ms: the camera rises from street level to look down on the whole network (`OPENING_REVEAL_MS`), and it holds. */
export const TITLE_MS = 6000;

/**
 * How long the whole network holds after a play, ms: after the history, the camera lies flat and draws
 * back (`WHOLE_FIT_MS`), and the whole network holds for three seconds; after a plan, it rises to it
 * slowly, lying flat as it goes (`FINALE_RISE_MS`).
 */
export const WHOLE_MS = 5000;

/** How long the network's numbers show, ms: the camera draws back to the panels' room, they come in round it, and hold. */
export const NUMBERS_MS = 10_000;

/** How long an end card shows, ms: long enough to read; a plan's card longer while its closing is said over it, and held after (`END_HOLD_MS`). */
export const END_MS = 8000;

/**
 * How long a plan's end card holds after its closing's last word, ms: its figures landed and its chord
 * ringing out, nothing moving, a summary to read before the outro takes it.
 */
export const END_HOLD_MS = 5000;

/**
 * How long the outro shows, ms: room for YouTube's end screen, which shows over a video's last 5 to 20
 * seconds: the whole network alone, dimmed, nothing else over it.
 */
export const OUTRO_MS = 10_000;

/** How long the plan's name shows over the map as it starts to play, ms, its fades included. */
export const PLAN_INTRO_MS = 6000;

/** How long the camera takes, as the title shows, to rise from street level at the network's heart to look down on the whole of it, ms. */
export const OPENING_REVEAL_MS = 5000;

/** How long the camera takes to draw back to the whole network, ms. */
export const WHOLE_FIT_MS = 2000;

/**
 * How long the camera takes, as a plan's last change is drawn, to rise from where it is to look down on
 * the whole network, flat, ms: one slow move, the city opening out under it as it lies flat.
 */
export const FINALE_RISE_MS = 4500;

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

/**
 * How a video's shots are fitted as its film is made (`videoFilmOf`): a play slowed for its clip's words left
 * as it is once it comes within some seconds of lasting as long as they take, and the most times a shot is
 * measured again. Slowed at each measure as far as the last one asks, such a play comes nearer each time,
 * never past them, as the share of it that keeps its own time at any speed (the camera's shortest moves,
 * `MIN_MOVE_MS`) grows, the more slowly the more of it that is; any other fit holds at its first measure.
 */
export const FIT = { seconds: 0.01, measures: 8 } as const;

/** Room kept clear at the map's edges as the video opens: nothing over the map but the title, over its middle. */
const OPENING_PADDING_SHARES = { top: 0.06, bottom: 0.06, left: 0.06, right: 0.06 };

/** Room kept clear at the map's edges while it plays, or shows the whole network: the date at the top, the caption at the bottom. */
const OPEN_MAP_PADDING_SHARES = { top: 0.16, bottom: 0.26, left: 0.08, right: 0.08 };

/** How far the network keeps from the edge beside a plan's end card, in `cqw`: the card, the margin it stands at and some room. */
const PLAN_END_CLEAR_CQW = PLAN_END_CQW + 7;

/** The coverage a video draws on its map, which the map draws once it has the city's outline (`MapProps.boundary`). */
const COVERAGE: OverlayRequest = { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES };

/**
 * How a video's shots frame the map, each kept clear of what lies over it then. A shot framed as the one
 * before it has no move of its own: its camera goes on as it was.
 */
export const FRAMINGS = {
  // As asked, close in at the network's heart at once, framing nothing: where the video opens.
  closeUp: { view: 'asked', camera: 'follow', padding: OPENING_PADDING_SHARES, overlay: null, arrives: { at: 'heart', ms: 0 } },
  // Flat, the whole network filling the frame, the title over it: risen to from the heart as the title shows.
  opening: { view: 'flat', camera: 'follow', padding: OPENING_PADDING_SHARES, overlay: null, arrives: { at: 'network', ms: OPENING_REVEAL_MS } },
  // As asked, the camera going to each change as it plays: the date at the top, the caption at the bottom.
  playing: { view: 'asked', camera: 'follow', padding: OPEN_MAP_PADDING_SHARES, overlay: null, arrives: null },
  // Flat, the whole network, drawn back to.
  whole: { view: 'flat', camera: 'follow', padding: OPEN_MAP_PADDING_SHARES, overlay: null, arrives: { at: 'network', ms: WHOLE_FIT_MS } },
  // Flat between the panels, down either side, the end card along the foot: the city's coverage drawn.
  insights: {
    view: 'flat',
    camera: 'follow',
    padding: { top: 0.08, bottom: 0.22, left: INSIGHTS_CLEAR_CQW / 100, right: INSIGHTS_CLEAR_CQW / 100 },
    overlay: COVERAGE,
    arrives: { at: 'network', ms: WHOLE_FIT_MS },
  },
  // After a plan, flat, risen to slowly from its last change without a cut: the whole network given all
  // but the side its end card lies down; today's coverage drawn, and what the plan gains on it spreading
  // over it as the camera rises, so the card's figures are the map's (`planGainOf`).
  finale: {
    view: 'flat',
    camera: 'follow',
    padding: { top: 0.06, bottom: 0.06, left: PLAN_END_CLEAR_CQW / 100, right: 0.05 },
    overlay: { ...COVERAGE, gain: true },
    arrives: { at: 'network', ms: FINALE_RISE_MS },
  },
  // A Short's: flat, the whole network in a tall frame, the year at the top right and the end card along the
  // foot, the camera still while it plays; risen to from the heart as the title shows.
  timelapse: {
    view: 'flat',
    camera: 'free',
    padding: { top: 0.14, bottom: 0.14, left: 0.06, right: 0.06 },
    overlay: null,
    arrives: { at: 'network', ms: OPENING_REVEAL_MS },
  },
} satisfies Record<string, VideoFraming>;

/**
 * How each piece clips carry over the map comes in and goes: fading in and out as the next clip comes,
 * which does not show it, but the panels, which go with their last clip, and the map dimmed, which darkens
 * as the camera draws back to the whole network.
 */
export const PIECE_MOTIONS: Record<CarriedPiece, PieceMotion> = {
  minimap: { inMs: FADE_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
  date: { inMs: FADE_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
  totals: { inMs: FADE_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
  panels: { inMs: FADE_MS, outMs: FADE_MS, goes: 'withItsClip' },
  end: { inMs: FADE_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
  planEnd: { inMs: FADE_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
  dim: { inMs: WHOLE_FIT_MS, outMs: FADE_MS, goes: 'asTheNextComes' },
};
