import { mapTextOf } from '@raillineage/core/mapText.utils';
import type { NameLead } from '@raillineage/core/names.types';
import type { MapText } from '@raillineage/map/transitMap.types';
import { INSIGHTS_CLEAR_CQW } from '~/features/video/insights/insights.constants';
import type { VideoCut } from '~/features/video/video.types';

/**
 * Which name leads in a video, a station's, a line's or a plan's, on its map, in its captions, its
 * panels and its plan cards: the city's own, as its people say it, English under it.
 */
export const VIDEO_NAME_LEAD: NameLead = 'local';

/** The words a video's map draws, said by core: each station by its own name first (`VIDEO_NAME_LEAD`). */
export const VIDEO_MAP_TEXT: MapText = mapTextOf(VIDEO_NAME_LEAD);

/** How fast the history plays unless its address asks otherwise (`speed`): a little slower than the explorer's does at first, each change given time to be read. */
export const VIDEO_SPEED = 1.5;

/** The speeds a video can be asked to play at (`?speed=`), its setup page's choices. */
export const VIDEO_SPEEDS: readonly number[] = [1, 1.25, 1.5, 2];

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

/** How far the end card keeps from each side, in `cqw`: clear of the panels beside it, or, in a Short, which has none, of the edge. */
export const END_CLEAR_CQW: Record<VideoCut, number> = { full: INSIGHTS_CLEAR_CQW, short: 6 };
