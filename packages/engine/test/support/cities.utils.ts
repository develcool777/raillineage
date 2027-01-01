import type { City } from '@raillineage/parser/city.types';
import type { LineId } from '@raillineage/parser/network.types';
import { readCity, storedCity } from '@raillineage/parser/stored.utils';
import { toIsoDate, toTimestamp } from '@raillineage/utils/date.utils';
import { CityEngine } from '../../src/facts/city.service';
import { NetworkFacts } from '../../src/facts/facts.service';

/**
 * A city, as the parser reads it: checked, so a city's test never plays a file the site would refuse.
 *
 * @param city - The city's id.
 * @returns The city.
 */
export const cityNetwork = (city: string): City => readCity(storedCity(city));

/** The stations either end of a stretch of a line's track. */
type TrackStretch = { segment: { stationA: string; stationB: string } };

/**
 * How many pieces some line segments make: stretches that share no station.
 *
 * @param lineSegments - The line segments.
 * @returns The count.
 */
const piecesOf = (lineSegments: TrackStretch[]): number => {
  const parent = new Map<string, string>();
  const root = (station: string): string => {
    const above = parent.get(station) ?? station;
    return above === station ? station : root(above);
  };
  for (const { segment } of lineSegments) parent.set(root(segment.stationA), root(segment.stationB));
  return new Set(lineSegments.map(({ segment }) => root(segment.stationA))).size;
};

/**
 * Where a network's history leaves a line in more pieces than before: each date a line, as it is
 * drawn then, comes apart. A line opening as a stretch of its own, or a works closure in its middle,
 * is history; a segment dated wrong is a bug that looks just the same, so each one is listed. Read
 * from the engine's track, the city's engine's raw network as the city is shown, as no fact says it:
 * a line's stops part where its track holds together through a junction its trains pass.
 *
 * @param city - The city.
 * @param hidden - Its lines hidden, in its order; without them, those it hides at first, as the app opens it.
 * @returns `<line> <date>: <n> pieces`, in date order.
 */
export const lineSplits = (city: City, hidden: readonly LineId[] = city.hiddenAtFirst): string[] => {
  const { index, timeline } = CityEngine.for(city).engine(hidden, null);
  const dated = timeline.steps.slice(0, timeline.datedCount);
  const pieces = new Map<string, number>();
  const splits: string[] = [];
  for (const [position, step] of dated.entries()) {
    // Counted once a day's steps have all played.
    if (dated[position + 1]?.time === step.time) continue;
    const cursor = position + 1;
    const byLine = new Map<string, TrackStretch[]>();
    for (const lineSegment of index.lineSegments) {
      if (!timeline.isOpen(lineSegment, cursor)) continue;
      const line = timeline.identityOf(lineSegment.line, cursor).id;
      byLine.set(line, [...(byLine.get(line) ?? []), lineSegment]);
    }
    for (const line of new Set([...pieces.keys(), ...byLine.keys()])) {
      const count = piecesOf(byLine.get(line) ?? []);
      if (count > Math.max(pieces.get(line) ?? 1, 1)) splits.push(`${line} ${toIsoDate(step.time)}: ${count} pieces`);
      pieces.set(line, count);
    }
  }
  return splits;
};

/**
 * What is closed for a while on a day, each stretch by its line, its ends and its dates.
 *
 * @param city - The city.
 * @param date - The day, as `2020-04-01`.
 * @returns `<line> <end> – <end> <first day closed> → <day back>`, `no date` for one nobody has dated, and `, whole line` where all of it is.
 */
export const closuresOn = (city: City, date: string): string[] => {
  const facts = NetworkFacts.create(city, {});
  const then = facts.asOf(facts.playheads.on(toTimestamp(date)));
  return then
    .closures()
    .map(
      ({ line, ends, since, until, wholeLine }) =>
        `${line.id} ${ends.map(end => then.names(end).name).join(' – ')} ${toIsoDate(since)} → ${until === null ? 'no date' : toIsoDate(until)}${wholeLine ? ', whole line' : ''}`,
    );
};
