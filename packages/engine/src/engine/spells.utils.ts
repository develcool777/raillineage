import type { Suspension } from '@raillineage/parser/network.types';
import { pushTo } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineSegment, SpellStretch } from './engine.types';
import type { NetworkIndex } from './index.service';
import type { Timeline } from './timeline.service';
import { connectedStretches } from './timeline.utils.ts';

// How a line leaves a segment, at a cursor: for a spell (`suspended` in the format), to come back, or
// for good. The one place it is worked out, for the map to draw it and the facts at a moment to list it.

/**
 * The day trains are back after a spell, as the network has it.
 *
 * @param spell - The spell.
 * @returns The timestamp; `Infinity` while nobody has said.
 */
export const returnDated = (spell: Suspension): number => (spell.until ? toTimestamp(spell.until) : Infinity);

/**
 * Whether a line's period on a segment ends in a spell, its trains to come back: a period follows it.
 *
 * @param lineSegment - The line's track on a segment.
 * @returns Whether it closes for a spell.
 */
export const closesForSpell = (lineSegment: LineSegment): boolean => lineSegment.next !== null;

/**
 * Whether a line is back on a segment it was suspended from: its period after this one open, or over too.
 *
 * @param timeline - The network's history.
 * @param lineSegment - The line's track on a segment.
 * @param cursor - The cursor.
 * @returns Whether it has returned.
 */
export const hasReturned = (timeline: Timeline, lineSegment: LineSegment, cursor: number): boolean =>
  lineSegment.next !== null && (timeline.isOpen(lineSegment.next, cursor) || timeline.hasClosed(lineSegment.next, cursor));

/**
 * Whether a line is suspended from a segment for a spell at a cursor: this period over, the next not yet open.
 *
 * @param timeline - The network's history.
 * @param lineSegment - The line's track on a segment.
 * @param cursor - The cursor.
 * @returns Whether its spell lasts.
 */
export const inLineSpell = (timeline: Timeline, lineSegment: LineSegment, cursor: number): boolean =>
  closesForSpell(lineSegment) && timeline.hasClosed(lineSegment, cursor) && !hasReturned(timeline, lineSegment, cursor);

/**
 * Whether a line leaves a segment for good as its period there ends: not for a spell, nor going out in
 * a gap (`LineGap`), drawn as a line hidden, its trains running on.
 *
 * @param index - The network, indexed.
 * @param lineSegment - The line's track on a segment.
 * @returns Whether it closes for good.
 */
export const closesForGood = (index: NetworkIndex, lineSegment: LineSegment): boolean =>
  lineSegment.closes !== null && !closesForSpell(lineSegment) && !index.goesOutAt(lineSegment.line, lineSegment.closes);

/**
 * Whether a line has left a segment for good at a cursor: its period there closed for good, and over.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param lineSegment - The line's track on a segment.
 * @param cursor - The cursor.
 * @returns Whether it is gone.
 */
export const closedForGood = (index: NetworkIndex, timeline: Timeline, lineSegment: LineSegment, cursor: number): boolean =>
  closesForGood(index, lineSegment) && timeline.hasClosed(lineSegment, cursor);

/**
 * Whether a line's track on a segment is away for a spell at a cursor: suspended, until its line is back
 * there, or as the change playing takes it for one. What the map draws paused, and what the facts list
 * as closed for a while.
 *
 * @param timeline - The network's history.
 * @param lineSegment - The line's track on a segment.
 * @param cursor - The cursor.
 * @param taken - The change playing takes it from the network.
 * @returns Whether it is away.
 */
export const awayForSpell = (timeline: Timeline, lineSegment: LineSegment, cursor: number, taken: boolean): boolean =>
  (taken && closesForSpell(lineSegment)) || inLineSpell(timeline, lineSegment, cursor);

/**
 * Whether a line's track on a segment is gone for good at a cursor: closed for good, or as the change
 * playing takes it for good. What the map draws grey.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param lineSegment - The line's track on a segment.
 * @param cursor - The cursor.
 * @param taken - The change playing takes it from the network.
 * @returns Whether it is gone.
 */
export const goneForGood = (index: NetworkIndex, timeline: Timeline, lineSegment: LineSegment, cursor: number, taken: boolean): boolean =>
  (taken && closesForGood(index, lineSegment)) || closedForGood(index, timeline, lineSegment, cursor);

/**
 * The day a line's trains are back on a segment after a spell.
 *
 * @param lineSegment - The line's period there that closes for the spell.
 * @returns The day its next period opens; `Infinity` while nobody has said.
 */
export const returnOf = (lineSegment: LineSegment): number => required(lineSegment.next?.opens, 'the day its trains return');

/**
 * Track closing, or closed, for spells, in stretches: each line's (as drawn) connected track whose
 * trains come back on one day, cut where that day differs.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param lineSegments - The track, each period one that closes for a spell.
 * @param cursor - The cursor the lines are drawn at.
 * @returns The stretches, nearest the network's centre first for each line and day.
 */
export const spellStretches = (index: NetworkIndex, timeline: Timeline, lineSegments: readonly LineSegment[], cursor: number): SpellStretch[] => {
  const byReturn = new Map<string, LineSegment[]>();
  for (const lineSegment of lineSegments) pushTo(byReturn, `${timeline.drawnAs(lineSegment.line, cursor)} ${returnOf(lineSegment)}`, lineSegment);
  return [...byReturn.values()].flatMap(group =>
    connectedStretches(group, station => index.coordOf(station), index.centre).map(stretch => {
      const first = required(stretch[0], 'a stretch of track');
      return {
        line: timeline.drawnAs(first.line, cursor),
        lineSegments: stretch,
        since: Math.min(...stretch.map(lineSegment => required(lineSegment.closes ?? undefined, 'the day its trains left'))),
        until: returnOf(first),
      };
    }),
  );
};
