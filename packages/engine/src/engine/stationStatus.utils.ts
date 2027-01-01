import type { LineId, StationId } from '@raillineage/parser/network.types';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { AwayLine, StationStatus } from '../facts/facts.types';
import type { NetworkIndex } from './index.service';
import { inLineSpell, returnOf } from './spells.utils.ts';
import type { Timeline } from './timeline.service';

// What a station is at a moment, as its lines call there or not: the one place it is worked out, for
// the map to write it under the station's name and the facts to list each line's dates there.

/**
 * When each line that ever called at a station first did, and when it stopped: the day the station
 * closed on it, or the last of its track there closing, once every piece of it has.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param station - The station.
 * @returns Each line's dates there, as timestamps: `Infinity` opened for a plan's undated line; `null` closed while it still calls, or will.
 */
export const callDatesAt = (index: NetworkIndex, timeline: Timeline, station: StationId): Map<LineId, { opened: number; closed: number | null }> => {
  const byLine = new Map<LineId, { opened: number; lastClosed: number; allClosed: boolean }>();
  for (const lineSegment of index.lineSegmentsAt(station)) {
    if (!timeline.everServes(station, lineSegment.line)) continue;
    // Timestamps before 1970 are negative: the latest close starts below any of them.
    const dates = byLine.get(lineSegment.line) ?? { opened: Infinity, lastClosed: -Infinity, allClosed: true };
    dates.opened = Math.min(dates.opened, lineSegment.opens);
    dates.lastClosed = Math.max(dates.lastClosed, lineSegment.closes ?? -Infinity);
    // A line has closed at a station only when every one of its segments there has.
    dates.allClosed &&= lineSegment.closes !== null;
    byLine.set(lineSegment.line, dates);
  }
  const closedOn = index.stationOf(station).closed ?? {};
  return new Map(
    [...byLine].map(([line, { opened, lastClosed, allClosed }]) => {
      // The station closed on it while it ran on, or its track there did.
      const stationClosed = closedOn[line];
      const trackClosed = allClosed ? lastClosed : null;
      return [line, { opened, closed: stationClosed === undefined ? trackClosed : toTimestamp(stationClosed) }];
    }),
  );
};

/**
 * The lines away from a station for a spell at a cursor, as drawn, each with the day it calls again
 * (the first, for one drawn as several), and whether any runs through meanwhile.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param station - The station.
 * @param cursor - The cursor.
 * @returns The lines away, and whether trains pass.
 */
const awayFrom = (index: NetworkIndex, timeline: Timeline, station: StationId, cursor: number): { away: Map<LineId, number>; passing: boolean } => {
  const away = new Map<LineId, number>();
  let passing = false;
  const note = (line: LineId, until: number) => {
    const drawn = timeline.drawnAs(line, cursor);
    away.set(drawn, Math.min(until, away.get(drawn) ?? Infinity));
  };
  for (const lineSegment of index.lineSegmentsAt(station)) {
    const { line } = lineSegment;
    if (inLineSpell(timeline, lineSegment, cursor) && timeline.servesStation(station, line, cursor)) note(line, returnOf(lineSegment));
    else if (timeline.isOpen(lineSegment, cursor)) {
      // Skipped for a spell, its trains running on through.
      const spell = timeline.stationSpellAt(station, line, cursor);
      if (spell) note(line, spell.until);
      passing ||= spell !== null;
    }
  }
  return { away, passing };
};

/**
 * What a station is at a cursor, where it is not simply served: closed for a spell, until its first
 * line calls again, its trains away from its track or passing through; some of its lines away while
 * the rest call; or every line that called there gone for good, since the last left.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param station - The station.
 * @param cursor - The cursor.
 * @returns Its status; `null` for one served as usual, or never served.
 */
export const stationStatusAt = (index: NetworkIndex, timeline: Timeline, station: StationId, cursor: number): StationStatus | null => {
  const calling = new Set(timeline.linesCallingAt(station, cursor));
  const { away, passing } = awayFrom(index, timeline, station, cursor);
  const stillAway: AwayLine[] = [...away].filter(([line]) => !calling.has(line)).map(([line, until]) => ({ line, until }));
  if (calling.size > 0) return stillAway.length > 0 ? { kind: 'partly', away: stillAway } : null;
  if (stillAway.length > 0) return { kind: passing ? 'passing' : 'closed', until: Math.min(...stillAway.map(({ until }) => until)) };
  const closings = [...callDatesAt(index, timeline, station).values()].map(({ closed }) => closed);
  if (closings.length === 0 || closings.includes(null)) return null;
  return { kind: 'gone', since: Math.max(...closings.map(closed => closed ?? -Infinity)) };
};
