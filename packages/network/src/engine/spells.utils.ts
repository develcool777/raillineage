import type { LineSegment } from './engine.types';
import type { Timeline } from './timeline.service';

// A line's spell on a segment at a cursor (`suspended` in the schema): the one place it is worked out,
// for the map to draw it and the facts at a moment to list it.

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
  lineSegment.next !== null && timeline.hasClosed(lineSegment, cursor) && !hasReturned(timeline, lineSegment, cursor);
