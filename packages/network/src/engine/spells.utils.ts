import { pushTo } from '@raillineage/core/collection.utils';
import { required } from '@raillineage/core/required.utils';
import type { LineSegment, SpellStretch } from './engine.types';
import type { NetworkIndex } from './index.service';
import type { Timeline } from './timeline.service';
import { connectedStretches } from './timeline.utils.ts';

// A line's spell on a segment at a cursor (`suspended` in the schema): the one place it is worked out,
// for the map to draw it and the facts at a moment to list it.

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
 * The day a line's trains are back on a segment after a spell.
 *
 * @param lineSegment - The line's period there that closes for the spell.
 * @returns The day its next period opens.
 */
const returnOf = (lineSegment: LineSegment): number => required(lineSegment.next?.opens, 'the day its trains return');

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
