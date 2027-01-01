import type { City, CityLine, CityPlan, CitySegment, CityStation } from '@raillineage/parser/city.types';
import type { LineId, PlanId, PlanTrack } from '@raillineage/parser/network.types';
import { samePair } from '@raillineage/parser/track.utils';
import { entriesOf, fromEntriesOf, keysOf, pairsOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineGap } from '../engine/engine.types';
import { lineColorOf } from '../engine/lineColor.utils.ts';
import { lineNamesOf } from '../engine/names.utils.ts';
import { gapsOf, lineWithout, runsOutside, stationOutside } from './aliases.utils.ts';
import type { NetworkChoice } from './facts.types';
import type { ShownCity } from './networks.types';

/**
 * Whether a city's network was never built: no track of its own, only plans.
 *
 * @param city - The city.
 * @returns True if it has plans and nothing else.
 */
export const isPlanOnly = (city: City): boolean => city.segments.length === 0 && keysOf(city.plans).length > 0;

/**
 * The plan a city is shown by when none is asked for and it was never built: its first.
 *
 * @param city - The city.
 * @returns Its first plan's id, or none if it has no plans.
 */
export const firstPlanOf = (city: City): PlanId | undefined => keysOf(city.plans)[0];

/**
 * The lines some ids name: a line by its own id, every line of a network by the network's; of those a
 * person may show or hide, each network's own (`CityNetworkInfo.lines`).
 *
 * @param city - The city, as stored.
 * @param ids - Ids of lines or networks; those it does not have name nothing.
 * @returns The lines, in its order.
 */
export const linesNamed = (city: City, ids: readonly string[]): LineId[] => {
  const named = new Set(ids);
  const lines = new Set(entriesOf(city.networks).flatMap(([id, info]) => (named.has(id) ? info.lines : info.lines.filter(line => named.has(line)))));
  return keysOf(city.lines).filter(line => lines.has(line));
};

/**
 * A station with what it says of lines no longer drawn left out.
 *
 * @param station - The station.
 * @param kept - Whether a line is still drawn.
 * @returns The station, its per-line notes trimmed.
 */
const stationWithLines = (station: CityStation, kept: (line: LineId) => boolean): CityStation => {
  const byLine = <Value>(record: Record<LineId, Value>): Record<LineId, Value> =>
    fromEntriesOf(entriesOf<LineId, Value>(record).filter(([line]) => kept(line)));
  return {
    ...station,
    infill: byLine(station.infill),
    closed: byLine(station.closed),
    suspended: byLine(station.suspended),
    passes: station.passes.filter(kept),
    reverses: station.reverses.filter(kept),
  };
};

/**
 * A segment with only some of its lines: its tracks with only theirs, and none said where they are left on one.
 *
 * @param segment - The segment.
 * @param lines - The lines left on it.
 * @returns The segment.
 */
const segmentWithLines = (segment: CitySegment, lines: CitySegment['lines']): CitySegment => {
  const left = segment.tracks.map(track => track.filter(line => Object.hasOwn(lines, line))).filter(track => track.length > 0);
  return { ...segment, lines, tracks: left.length > 1 ? left : [] };
};

/**
 * The lines left with some hidden: those drawn, without their aliases to lines hidden, and the pseudo
 * lines one of them is still drawn as.
 *
 * @param city - The city, as stored.
 * @param hidden - The lines hidden.
 * @returns The lines, in its order.
 */
const linesLeft = (city: City, hidden: Set<LineId>): Record<LineId, CityLine> => {
  const drawn = entriesOf(city.lines).flatMap(([id, line]): [LineId, CityLine][] => (line.pseudo || hidden.has(id) ? [] : [[id, lineWithout(line, hidden)]]));
  const drawnAs = new Set(drawn.flatMap(([, line]) => line.aliases.map(alias => alias.as)));
  const kept = new Map([...drawn, ...entriesOf(city.lines).filter(([id, line]) => line.pseudo && drawnAs.has(id))]);
  // In the city's order.
  return fromEntriesOf(
    keysOf(city.lines).flatMap((id): [LineId, CityLine][] => {
      const line = kept.get(id);
      return line ? [[id, line]] : [];
    }),
  );
};

/**
 * Whether one of a plan's sections links a segment's two stations, one after the other.
 *
 * @param plan - The plan.
 * @param segment - The segment.
 * @returns True if one does.
 */
const linksStations = (plan: CityPlan, segment: CitySegment): boolean =>
  plan.sections.some(section => pairsOf(section.stations).some(([stationA, stationB]) => samePair({ stationA, stationB }, segment)));

/**
 * Where the timeline starts with some lines hidden: the city's start, or an older one of a network
 * one of its lines drawn is in.
 *
 * @param city - The city, as stored.
 * @param drawn - Whether a line is drawn.
 * @returns The earliest, as a timestamp.
 */
const startShown = (city: City, drawn: (line: LineId) => boolean): number => {
  let { start } = city.meta;
  for (const [id, line] of entriesOf(city.lines)) {
    const own = drawn(id) ? (city.networks[line.network]?.start ?? null) : null;
    if (own !== null && own < start) start = own;
  }
  return start;
};

/**
 * A station a plan builds on that went with the lines hidden, as the plan's own: its place and its names,
 * none of its history.
 *
 * @param station - The station, as the city has it.
 * @returns It, the plan's.
 */
const adoptedStation = ({ name, names, coordinate }: CityStation): CityStation => ({
  name,
  names,
  coordinate,
  infill: {},
  closed: {},
  suspended: {},
  passes: [],
  reverses: [],
  formerNames: [],
});

/**
 * The city with some lines hidden, as if they were not there: their track, the stations only they
 * served and the changes to those go, and the years another line was drawn as one of them (an alias),
 * its gaps, which the engine cuts its runs at; a station only they served that a plan builds on is
 * that plan's own, as it would be without them, and so is their track between two stations a plan's
 * section links, so the plan runs where they ran; a plan keeps its sections on lines still drawn, its
 * stations only those use, and goes once it has none. A network older than the city starts the
 * timeline at its own start while one of its lines shows.
 *
 * @param city - The city, as stored.
 * @param hidden - The lines hidden.
 * @returns The city shown, the one given where nothing is hidden and nothing starts it earlier, and each line's gaps.
 */
export const withLinesHidden = (city: City, hidden: readonly LineId[]): ShownCity => {
  const hiddenSet = new Set(hidden);
  // A pseudo line has no track of its own: drawn are the lines not hidden.
  const drawn = (line: LineId): boolean => !hiddenSet.has(line) && city.lines[line]?.pseudo !== true;
  const start = startShown(city, drawn);
  const meta = start === city.meta.start ? city.meta : { ...city.meta, start };
  if (hiddenSet.size === 0) return { city: meta === city.meta ? city : { ...city, meta }, gaps: new Map() };
  const lines = linesLeft(city, hiddenSet);
  const gaps = gapsOf(city.lines, hiddenSet);
  const gapsOfLine = (line: LineId): readonly LineGap[] => gaps.get(line) ?? [];
  const runsLeft = (segment: CitySegment) => entriesOf(segment.lines).filter(([line, run]) => drawn(line) && runsOutside(run, gapsOfLine(line)));
  const segments = city.segments.flatMap(segment => {
    const left = runsLeft(segment);
    return left.length > 0 ? [segmentWithLines(segment, fromEntriesOf(left))] : [];
  });
  const trackGone = city.segments.filter(segment => runsLeft(segment).length === 0);
  const servedBefore = new Set(city.segments.flatMap(segment => [segment.stationA, segment.stationB]));
  const served = new Set(segments.flatMap(segment => [segment.stationA, segment.stationB]));
  const gone = servedBefore.difference(served);
  const plans = fromEntriesOf(
    entriesOf(city.plans).flatMap(([id, plan]): [PlanId, CityPlan][] => {
      const sections = plan.sections.filter(section => drawn(section.line) || plan.lines[section.line] !== undefined);
      if (sections.length === 0) return [];
      if (sections.length === plan.sections.length) return [[id, plan]];
      // A station of the plan's own that only the sections left out reach goes with them.
      const reached = new Set(sections.flatMap(section => section.stations));
      const stations = entriesOf(plan.stations).filter(([station]) => reached.has(station));
      const transfers = plan.transfers.filter(({ stationA, stationB }) =>
        [stationA, stationB].every(station => reached.has(station) || (station in city.stations && !gone.has(station))),
      );
      return [[id, { ...plan, sections, stations: fromEntriesOf(stations), transfers }]];
    }),
  );
  const stations = fromEntriesOf(
    entriesOf(city.stations)
      .filter(([id]) => !gone.has(id))
      .map(([id, station]) => [id, stationOutside(stationWithLines(station, drawn), gaps)] as const),
  );
  // A plan's station that is gone becomes the plan's own: its place and name, none of its history; and
  // so does track gone between two stations a section links, where the plan says none: it runs there still.
  const plansShown = fromEntriesOf(
    entriesOf(plans).map(([id, plan]): [PlanId, CityPlan] => {
      const own = [...new Set(plan.sections.flatMap(section => section.stations.filter(station => gone.has(station))))];
      const track = trackGone.filter(segment => linksStations(plan, segment) && plan.track.every(given => !samePair(given, segment)));
      if (own.length === 0 && track.length === 0) return [id, plan];
      // A station is gone only if the city had it.
      const adopted = own.map(station => [station, adoptedStation(required(city.stations[station], `station ${station}`))] as const);
      const ownTrack = track.map(({ stationA, stationB, coordinates }): PlanTrack => ({ stationA, stationB, coordinates }));
      return [id, { ...plan, stations: { ...plan.stations, ...fromEntriesOf(adopted) }, track: [...plan.track, ...ownTrack] }];
    }),
  );
  const networksUsed = new Set([...Object.values(lines), ...Object.values(plansShown).flatMap(plan => Object.values(plan.lines))].map(line => line.network));
  return {
    city: {
      ...city,
      meta,
      networks: fromEntriesOf(
        entriesOf(city.networks)
          .filter(([id]) => networksUsed.has(id))
          .map(([id, info]) => [id, { ...info, lines: info.lines.filter(line => Object.hasOwn(lines, line)) }] as const),
      ),
      lines,
      stations,
      segments,
      transfers: city.transfers.filter(({ stationA, stationB }) => stationA in stations && stationB in stations),
      plans: plansShown,
      hiddenAtFirst: city.hiddenAtFirst.filter(line => Object.hasOwn(lines, line)),
    },
    gaps,
  };
};

/**
 * Each network with the lines a person may show or hide, for a list to do it.
 *
 * @param city - The city, as stored.
 * @param hidden - The lines hidden.
 * @returns Each network with one, in the city's order.
 */
export const networkChoicesOf = (city: City, hidden: readonly LineId[]): NetworkChoice[] =>
  entriesOf(city.networks).flatMap(([id, info]) => {
    const lines = info.lines.map(lineId => {
      const line = required(city.lines[lineId], `line ${lineId}`);
      return { id: lineId, ...lineNamesOf(line), color: lineColorOf(line), shown: !hidden.includes(lineId) };
    });
    return lines.length > 0 ? [{ id, name: info.name, lines }] : [];
  });
