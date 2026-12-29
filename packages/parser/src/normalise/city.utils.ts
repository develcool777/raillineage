import { entriesOf, fromEntriesOf, keysOf } from '@raillineage/utils/collection.utils';
import type { IsoDate } from '@raillineage/utils/date.types';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { City, CityLine, CityNetworkInfo, CityPlan, CitySegment, CityStation, CitySuspension } from '../format/city.types';
import type { Line, LineId, Network, NetworkId, NetworkInfo, Plan, Segment, Station, Suspension } from '../format/network.types';
import { segmentIdOf } from './segmentIds.utils.ts';

/**
 * A record with each of its values made another, under the same keys.
 *
 * @param record - The record.
 * @param valueOf - What each value becomes, given its key.
 * @returns The record made.
 */
const mapped = <Key extends string, Value, Made>(record: Partial<Record<Key, Value>>, valueOf: (value: Value, key: Key) => Made): Record<Key, Made> =>
  fromEntriesOf(entriesOf(record).map(([key, value]) => [key, valueOf(value, key)]));

/**
 * A day the file may leave out, as a timestamp.
 *
 * @param date - The day, if given.
 * @returns Its timestamp; `null` for none.
 */
const timestampOrNull = (date: IsoDate | undefined): number | null => (date === undefined ? null : toTimestamp(date));

/**
 * A spell without trains, its days as timestamps.
 *
 * @param spell - The spell, as written.
 * @returns It.
 */
const suspensionOf = ({ from, until }: Suspension): CitySuspension => ({ from: toTimestamp(from), until: timestampOrNull(until) });

/**
 * A line, its defaults given.
 *
 * @param line - The line, as written.
 * @returns It.
 */
const lineOf = (line: Line): CityLine => ({
  name: line.name,
  fullName: line.fullName ?? null,
  names: line.names ?? {},
  network: line.network,
  mode: line.mode,
  color: line.color,
  darkColor: line.darkColor ?? line.color,
  aliases: (line.aliases ?? []).map(alias => ({ until: toTimestamp(alias.until), as: alias.as, text: alias.text })),
  pseudo: line.pseudo ?? false,
  way: line.way ?? null,
});

/**
 * A station, its dates as timestamps and its defaults given.
 *
 * @param station - The station, as written.
 * @returns It.
 */
const stationOf = (station: Station): CityStation => ({
  name: station.name,
  names: station.names ?? {},
  coordinate: station.coordinate,
  infill: mapped(station.infill ?? {}, toTimestamp),
  closed: mapped(station.closed ?? {}, toTimestamp),
  suspended: mapped(station.suspended ?? {}, spells => spells.map(suspensionOf)),
  passes: station.passes ?? [],
  reverses: station.reverses ?? [],
  formerNames: (station.formerNames ?? []).map(former => ({ name: former.name, names: former.names ?? {}, until: toTimestamp(former.until) })),
});

/**
 * A segment, its id given and its lines' dates as timestamps.
 *
 * @param segment - The segment, as written.
 * @returns It.
 */
const segmentOf = (segment: Segment): CitySegment => ({
  id: segment.id ?? segmentIdOf(segment.stationA, segment.stationB),
  stationA: segment.stationA,
  stationB: segment.stationB,
  coordinates: segment.coordinates,
  lines: mapped(segment.lines, run => ({ open: toTimestamp(run.open), close: timestampOrNull(run.close), suspended: (run.suspended ?? []).map(suspensionOf) })),
  tracks: segment.tracks ?? [],
});

/**
 * A plan, its lines and stations as the city's are and its defaults given.
 *
 * @param plan - The plan, as written.
 * @returns It.
 */
const planOf = (plan: Plan): CityPlan => ({
  name: plan.name,
  names: plan.names ?? {},
  status: plan.status,
  description: plan.description ?? null,
  narration: plan.narration ?? [],
  closing: plan.closing ?? [],
  lines: mapped(plan.lines ?? {}, lineOf),
  stations: mapped(plan.stations ?? {}, stationOf),
  sections: plan.sections,
  track: plan.track ?? [],
  transfers: plan.transfers ?? [],
});

/**
 * A network, with the lines under it a person may show or hide.
 *
 * @param info - The network, as written.
 * @param id - Its id.
 * @param lines - The city's lines.
 * @returns It.
 */
const networkOf = (info: NetworkInfo, id: NetworkId, lines: Record<LineId, CityLine>): CityNetworkInfo => ({
  name: info.name,
  names: info.names ?? {},
  hidden: info.hidden ?? false,
  start: timestampOrNull(info.start),
  lines: entriesOf(lines)
    .filter(([, line]) => line.network === id && !line.pseudo)
    .map(([line]) => line),
});

/**
 * A city's network as everything past the parser reads it (`City`): its dates as timestamps, every part it
 * leaves out given its default, each network's lines listed, the lines hidden at first named and each segment
 * given its id. Whatever reads a file reads it so, once: in Node once it is checked (`readCity`), in the
 * browser as it is served (`fetchCity`).
 *
 * @param network - The network, as written: its shape sound; a reference to nothing names nothing here.
 * @returns The city.
 */
export const cityOf = (network: Network): City => {
  const lines = mapped(network.lines, lineOf);
  const networks = mapped(network.networks, (info, id) => networkOf(info, id, lines));
  const hidden = new Set(Object.values(networks).flatMap(info => (info.hidden ? info.lines : [])));
  return {
    meta: { ...network.meta, start: toTimestamp(network.meta.start), built: toTimestamp(network.meta.built) },
    networks,
    lines,
    stations: mapped(network.stations, stationOf),
    segments: network.segments.map(segmentOf),
    transfers: network.transfers ?? [],
    plans: mapped(network.plans ?? {}, planOf),
    hiddenAtFirst: keysOf(lines).filter(line => hidden.has(line)),
    pronunciations: network.pronunciations ?? {},
  };
};
