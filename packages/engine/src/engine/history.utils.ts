import type { LineId, StationId } from '@raillineage/parser/network.types';
import { decadeOf, endOfYear, yearOf } from '@raillineage/utils/date.utils';
import type { DecadeOpenings, YearStats, NetworkStats } from '../facts/facts.types';
import type { TrackSegment } from './engine.types';
import type { OpenNetwork } from './history.types';
import type { NetworkIndex } from './index.service';
import type { Timeline } from './timeline.service';

/**
 * What is open at a cursor: the stations a line calls at (with those lines), the track, and the
 * lines as they are drawn.
 *
 * @param index - The network.
 * @param timeline - When each line opened, closed and called where.
 * @param cursor - The cursor.
 * @returns The stations with the lines calling at each, the segments and the lines open.
 */
export const networkAt = (index: NetworkIndex, timeline: Timeline, cursor: number): OpenNetwork => {
  const stations = new Map<StationId, Set<LineId>>();
  const segments = new Set<TrackSegment>();
  const lines = new Set<LineId>();
  for (const lineSegment of index.lineSegments) {
    if (!timeline.isOpen(lineSegment, cursor)) continue;
    segments.add(lineSegment.segment);
    const drawnAs = timeline.drawnAs(lineSegment.line, cursor);
    lines.add(drawnAs);
    for (const station of [lineSegment.segment.stationA, lineSegment.segment.stationB]) {
      if (timeline.callsAt(lineSegment, station, cursor)) stations.set(station, (stations.get(station) ?? new Set()).add(drawnAs));
    }
  }
  return { stations, segments, lines };
};

/**
 * The network's size at a cursor, counted as the map counts it with every line shown, but without
 * drawing it: cheap enough to take for every year.
 *
 * @param index - The network.
 * @param timeline - When each line opened, closed and called where.
 * @param cursor - The cursor.
 * @returns Its stations, km of track and lines.
 */
export const statsAt = (index: NetworkIndex, timeline: Timeline, cursor: number): NetworkStats => {
  const { stations, segments, lines } = networkAt(index, timeline, cursor);
  const km = [...segments].reduce((total, segment) => total + segment.lengthKm, 0);
  return { stations: stations.size, km, lines: lines.size };
};

/**
 * The network's size as a change is drawn: its stations and lines whole, each counted as soon as the
 * change has begun to reach it, its track as far as it has got. A closure counts down the same way.
 *
 * @param done - Its size before the change.
 * @param after - Its size once it is done.
 * @param progress - How far the change has been drawn, 0 to 1.
 * @returns Its size at that point.
 */
export const statsDrawn = (done: NetworkStats, after: NetworkStats, progress: number): NetworkStats => {
  const begun = (from: number, to: number) => from + Math.sign(to - from) * Math.ceil(Math.abs(to - from) * progress);
  return { stations: begun(done.stations, after.stations), km: done.km + (after.km - done.km) * progress, lines: begun(done.lines, after.lines) };
};

/**
 * The network at the end of each year, from the year of its start to `untilYear`. Plans have no date,
 * so they are not in it.
 *
 * @param index - The network.
 * @param timeline - When each line opened, closed and called where.
 * @param untilYear - The last year to take: this year, for a history up to today.
 * @returns The years.
 */
export const networkHistory = (index: NetworkIndex, timeline: Timeline, untilYear: number): YearStats[] => {
  const years: YearStats[] = [];
  for (let year = yearOf(timeline.start); year <= untilYear; year++) years.push({ year, ...statsAt(index, timeline, timeline.cursorAt(endOfYear(year))) });
  return years;
};

/**
 * How many stations first opened in each decade, every decade from the first opening to the last
 * kept, one with none too.
 *
 * @param years - The year each station opened.
 * @returns The decades, earliest first.
 */
export const openingsByDecade = (years: Iterable<number>): DecadeOpenings[] => {
  const counts = new Map<number, number>();
  for (const year of years) {
    const decade = decadeOf(year);
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }
  if (counts.size === 0) return [];
  const decades = [...counts.keys()];
  const openings: DecadeOpenings[] = [];
  for (let decade = Math.min(...decades); decade <= Math.max(...decades); decade += 10) openings.push({ decade, stations: counts.get(decade) ?? 0 });
  return openings;
};

/**
 * The decade most stations first opened in.
 *
 * @param decades - How many opened in each, earliest first.
 * @returns The busiest, the earliest of a tie; `null` for none.
 */
export const busiestDecade = (decades: DecadeOpenings[]): DecadeOpenings | null =>
  decades.toSorted((first, second) => second.stations - first.stations)[0] ?? null;
