import type { City, CityPlan } from '@raillineage/parser/city.types';
import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { BuiltPlan } from '@raillineage/parser/plan.types';
import { firstDifference, keysOf, pushTo } from '@raillineage/utils/collection.utils';
import { yearOf } from '@raillineage/utils/date.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import type { TrackSegment } from '../engine/engine.types';
import { networkAt } from '../engine/history.utils.ts';
import type { NetworkIndex } from '../engine/index.service';
import { lineColorOf } from '../engine/lineColor.utils.ts';
import { lineLengthKm } from '../engine/lineDetails.utils.ts';
import { lineNamesOf } from '../engine/names.utils.ts';
import type { Timeline } from '../engine/timeline.service';
import { REACH_BANDS } from './facts.constants.ts';
import type {
  LineInfo,
  NetworkRecords,
  NetworkSketch,
  NetworkStats,
  NetworkSummary,
  Playhead,
  PlanFacts,
  ReachedSegment,
  StationLineInfo,
} from './facts.types';
import type { DatedLine, RecordsSource } from './moment.types';

/**
 * What a plan would add to its network, for its card.
 *
 * @param plan - The plan.
 * @param built - The plan built on the network: its track, and its lines.
 * @param has - Whether the network has a station today: a line calls there, or will again after a spell closed.
 * @returns The stations its sections reach that it does not have, the track it lays, and the lines it builds on.
 */
export const planFacts = (plan: CityPlan, built: BuiltPlan, has: (station: StationId) => boolean): PlanFacts => {
  const reached = new Set(plan.sections.flatMap(section => section.stations));
  return {
    stations: [...reached].filter(station => !has(station)).length,
    km: built.laidKm,
    lines: [...new Set(built.sections.map(section => section.line))].map(id => {
      const line = required(built.city.lines[id], `line ${id}`);
      return { id, ...lineNamesOf(line), color: lineColorOf(line) };
    }),
  };
};

/**
 * How a network sums up, for a list of cities: its city, the year it opened, and its size as built.
 *
 * @param city - The city, as shown.
 * @param size - The network as built: its lines and its stations, as the map counts them.
 * @param opened - The day it opened; `null` for one never built.
 * @param planOnly - Whether it was never built: its size its first plan's.
 * @returns Its summary.
 */
export const summaryOf = (city: City, size: NetworkStats, opened: number | null, planOnly: boolean): NetworkSummary => ({
  name: city.meta.city,
  country: city.meta.country,
  networks: Object.values(city.networks).map(brand => brand.name),
  openedYear: opened === null ? null : yearOf(opened),
  planOnly,
  plans: keysOf(city.plans).length,
  lines: size.lines,
  stations: size.stations,
});

/**
 * A line as a list shows it, whatever it is drawn as.
 *
 * @param index - The network, indexed.
 * @param id - The line id.
 * @returns The line.
 */
export const lineInfoOf = (index: NetworkIndex, id: LineId): LineInfo => {
  const line = index.lineOf(id);
  const opens = index.lineOpens(id);
  return {
    id,
    ...lineNamesOf(line),
    network: line.network,
    networkName: required(index.city.networks[line.network], `network ${line.network}`).name,
    color: index.colorOf(id),
    opened: Number.isFinite(opens) ? opens : null,
  };
};

/**
 * A network at a glance, as it stands at a cursor: each line's track as the map draws it (a segment
 * shared by several, its first line's), the network's first line last, to lie on top; and the box round
 * that track (`NetworkIndex.extentOf`), what a picture of it frames.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param cursor - The cursor.
 * @param dashed - Whether it is drawn dashed.
 * @returns The track by line, bottom first, and its extent.
 */
export const sketchOf = (index: NetworkIndex, timeline: Timeline, cursor: number, dashed: boolean): NetworkSketch => {
  const firstLines = new Map<TrackSegment, LineId>();
  for (const lineSegment of index.lineSegments) {
    if (!timeline.isOpen(lineSegment, cursor)) continue;
    const drawn = timeline.drawnAs(lineSegment.line, cursor);
    const known = firstLines.get(lineSegment.segment);
    if (known === undefined || index.compareLines(drawn, known) < 0) firstLines.set(lineSegment.segment, drawn);
  }
  const byLine = new Map<LineId, LngLat[][]>();
  for (const [segment, line] of firstLines) pushTo(byLine, line, segment.coordinates);
  const lines = [...byLine]
    .toSorted(([one], [other]) => index.compareLines(other, one))
    .map(([line, paths]) => ({ line, color: index.colorOf(line), paths, dashed }));
  return { lines, extent: index.extentOf(firstLines.keys()) };
};

/**
 * The band a time falls in: the last has no end, so every time finds one.
 *
 * @param minutes - How long it takes.
 * @returns The band's place in `REACH_BANDS`.
 */
export const bandOf = (minutes: number): number => REACH_BANDS.findIndex(entry => entry.upTo === null || minutes <= entry.upTo);

/**
 * The track a reach colours: each segment with a reached station at an end, timed as the mean of its
 * ends' times, or the one end's when only one is reached (a station its lines pass by).
 *
 * @param minutes - Minutes to each station reached, by id, the start's included.
 * @param segments - The segments open on the date, each once.
 * @param segments.id - The segment's id.
 * @param segments.stationA - One end.
 * @param segments.stationB - The other end.
 * @returns The segments reached, with their times.
 */
export const reachedSegments = (
  minutes: ReadonlyMap<StationId, number>,
  segments: Iterable<{ id: SegmentId; stationA: StationId; stationB: StationId }>,
): ReachedSegment[] => {
  const reached: ReachedSegment[] = [];
  for (const segment of segments) {
    const ends = [minutes.get(segment.stationA), minutes.get(segment.stationB)].filter((time): time is number => time !== undefined);
    if (ends.length > 0) reached.push({ segment: segment.id, minutes: ends.reduce((total, time) => total + time, 0) / ends.length });
  }
  return reached;
};

/**
 * The network's records at a moment: the stations open longest, those most lines call at, and the
 * longest lines.
 *
 * @param source - The network, its history and its lines' colours.
 * @param count - How many of each.
 * @param moment - The moment.
 * @returns The records.
 */
export const recordsOf = (source: RecordsSource, count: number, moment: Playhead): NetworkRecords => {
  const { index, timeline, openings } = source;
  const { stations, lines: drawn } = networkAt(index, timeline, moment.cursor);
  const oldest = [...stations.keys()]
    .flatMap(station => {
      const opened = openings.get(station);
      return opened === undefined ? [] : [{ id: station, opened }];
    })
    .toSorted((first, second) => firstDifference(first.opened - second.opened, first.id.localeCompare(second.id)))
    .slice(0, count)
    .map(({ id, opened }) => ({ id, year: yearOf(opened) }));
  const busiest = [...stations]
    .map(([station, lines]) => ({
      id: station,
      lines: [...lines].toSorted(index.compareLines).map(line => index.namedLine(line)),
    }))
    .toSorted((first, second) => firstDifference(second.lines.length - first.lines.length, first.id.localeCompare(second.id)))
    .slice(0, count);
  const longest = [...drawn]
    .toSorted(index.compareLines)
    .map(line => ({
      ...index.namedLine(line),
      km: lineLengthKm(index, timeline, timeline.linesDrawnAs(line, moment.cursor), moment.cursor),
    }))
    .toSorted((first, second) => second.km - first.km)
    .slice(0, count);
  return { oldest, busiest, longest };
};

/**
 * A station's lines as the map draws them at a moment: lines drawn as one are one, opening with the
 * first of them, and closed once all of them are, with the last.
 *
 * @param dated - Each line's dates there, with what it is drawn as.
 * @returns Each line as drawn, once.
 */
export const linesAsDrawn = (dated: DatedLine[]): DatedLine[] => {
  const byLine = new Map<LineId, DatedLine[]>();
  for (const line of dated) pushTo(byLine, line.drawn, line);
  return [...byLine].map(([drawn, lines]) => {
    const closings = lines.flatMap(line => line.closed ?? []);
    const openings = lines.flatMap(line => line.opened ?? []);
    return {
      drawn,
      opened: openings.length > 0 ? Math.min(...openings) : null,
      closed: closings.length === lines.length ? Math.max(...closings) : undefined,
    };
  });
};

/**
 * Orders a station's lines by when they opened there, a plan's undated lines last.
 *
 * @param first - One line.
 * @param second - The other.
 * @returns Negative if the first comes first.
 */
export const byOpening = (first: StationLineInfo, second: StationLineInfo): number =>
  firstDifference((first.opened === null ? 1 : 0) - (second.opened === null ? 1 : 0), (first.opened ?? 0) - (second.opened ?? 0));
