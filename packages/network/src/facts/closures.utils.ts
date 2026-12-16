import { entriesOf, firstDifference, keysOf } from '@raillineage/core/collection.utils';
import type { IsoDate } from '@raillineage/core/date.types';
import { DAY_MS, toIsoDate } from '@raillineage/core/date.utils';
import { required } from '@raillineage/core/required.utils';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { LineSegment } from '../engine/engine.types';
import type { NetworkIndex } from '../engine/index.service';
import { lineRuns } from '../engine/lineDetails.utils.ts';
import { inLineSpell, spellStretches } from '../engine/spells.utils.ts';
import type { Timeline } from '../engine/timeline.service';
import type { ClosureInfo, Playhead } from './facts.types';

/**
 * The stations where a stretch's track ends: those only one of its segments reaches; a loop, which has
 * none, by its first station.
 *
 * @param stretch - A connected stretch's line segments.
 * @returns Their ids.
 */
export const stretchEnds = (stretch: LineSegment[]): StationId[] => {
  const reached = new Map<StationId, number>();
  for (const { stationA, stationB } of new Set(stretch.map(lineSegment => lineSegment.segment)))
    for (const station of [stationA, stationB]) reached.set(station, (reached.get(station) ?? 0) + 1);
  const ends = [...reached].filter(([, count]) => count === 1).map(([station]) => station);
  return ends.length > 0 ? ends : [required(stretch[0], 'a stretch of track').segment.stationA];
};

/**
 * A closed stretch's ends in the order its line runs, as its diagram lists its stops: where they stood
 * on it the day before it closed, all of it running; as they are where no run then holds them all.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param lines - The lines drawn as the closed one.
 * @param since - The first day without its trains.
 * @param ends - The stretch's ends.
 * @returns Them in order.
 */
const inLineOrder = (index: NetworkIndex, timeline: Timeline, lines: readonly LineId[], since: number, ends: StationId[]): StationId[] => {
  const before = timeline.cursorAt(since - DAY_MS);
  const run = lineRuns(index, timeline, lines, before).find(each => ends.every(end => each.stations.includes(end)));
  return run ? ends.toSorted((first, second) => run.stations.indexOf(first) - run.stations.indexOf(second)) : ends;
};

/**
 * The day something closed for a while is back, as the facts say it.
 *
 * @param until - The timestamp; `Infinity` while nobody has said.
 * @returns The date, or `null`.
 */
const returnDay = (until: number): IsoDate | null => (Number.isFinite(until) ? toIsoDate(until) : null);

/**
 * Which of two closures comes back first: one with no return dated after any with one.
 *
 * @param first - One.
 * @param second - The other.
 * @returns Below zero for the first, above for the second, zero for both together.
 */
const soonestBack = ({ until: first }: ClosureInfo, { until: second }: ClosureInfo): number => {
  if (first === null || second === null) return Number(first === null) - Number(second === null);
  return first.localeCompare(second);
};

/**
 * What is closed for a while at a moment, to come back: each stretch of a line's track its trains are away
 * from, cut where the day they return differs, and each station a line runs through without calling. A
 * line drawn as another is that line.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param moment - The moment.
 * @returns Them in the lines' order, the soonest back first, those with no return dated last.
 */
export const closuresAt = (index: NetworkIndex, timeline: Timeline, moment: Playhead): ClosureInfo[] => {
  const { cursor, time } = moment;
  const running = new Set(
    index.lineSegments.filter(lineSegment => timeline.isOpen(lineSegment, cursor)).map(lineSegment => timeline.drawnAs(lineSegment.line, cursor)),
  );
  const away = index.lineSegments.filter(lineSegment => inLineSpell(timeline, lineSegment, cursor));
  const track = spellStretches(index, timeline, away, cursor).map(({ line, lineSegments, since, until }): ClosureInfo => ({
    kind: 'track',
    line: index.namedLine(line),
    ends: inLineOrder(index, timeline, timeline.linesDrawnAs(line, cursor), since, stretchEnds(lineSegments)).map(station =>
      timeline.names.stop(station, cursor, time),
    ),
    since: toIsoDate(since),
    until: returnDay(until),
    wholeLine: !running.has(line),
  }));
  // Lines drawn as one, closed at a station together, are one closure there.
  const stations = new Map<string, ClosureInfo>();
  for (const [station, info] of entriesOf(index.network.stations))
    for (const line of keysOf(info.suspended ?? {})) {
      const spell = timeline.stationSpellAt(station, line, cursor);
      if (!spell) continue;
      const drawn = timeline.drawnAs(line, cursor);
      stations.set(`${drawn} ${station} ${spell.since} ${spell.until}`, {
        kind: 'station',
        line: index.namedLine(drawn),
        ends: [timeline.names.stop(station, cursor, time)],
        since: toIsoDate(spell.since),
        until: returnDay(spell.until),
        wholeLine: false,
      });
    }
  const lineOf = (closure: ClosureInfo): LineId => closure.line.id;
  return [...track, ...stations.values()].toSorted((first, second) =>
    firstDifference(index.compareLines(lineOf(first), lineOf(second)), soonestBack(first, second), first.since.localeCompare(second.since)),
  );
};
