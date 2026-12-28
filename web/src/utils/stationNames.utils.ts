import type { NameLead } from '@raillineage/core/names.types';
import { namesLed } from '@raillineage/core/names.utils';
import type { Names, StationSummary } from '@raillineage/engine/facts.types';
import type { FactsAt } from '@raillineage/engine/moment.service';
import type { StationId } from '@raillineage/parser/network.types';
import type { NamedStation, NamedSummary, StationNamer } from '~/utils/stationNames.types';

/**
 * The one way the app names a station: by its names at a moment, as the network answers them, the
 * one the page shows first leading (`PAGE_NAME_LEAD`, `VIDEO_NAME_LEAD`).
 *
 * @param then - The network at the moment shown.
 * @param lead - Which name leads.
 * @returns The namer.
 */
export const stationNamerOf =
  (then: Pick<FactsAt, 'names'>, lead: NameLead): StationNamer =>
  station =>
    namesLed(then.names(station), lead);

/**
 * A station with its names as shown.
 *
 * @param names - How stations are named.
 * @param station - The station's id.
 * @returns It, named.
 */
export const namedStation = (names: StationNamer, station: StationId): NamedStation => ({ id: station, ...names(station) });

/**
 * Two things in the order of the names shown.
 *
 * @param first - One.
 * @param second - The other.
 * @returns Which comes first.
 */
export const byName = (first: Names, second: Names): number => first.name.localeCompare(second.name);

/**
 * The stations on the map, named, in the order of their names: what a search and the Stations list hold.
 *
 * @param names - How stations are named.
 * @param stations - The stations, as the network gives them.
 * @returns Them, named and in order.
 */
export const namedSummaries = (names: StationNamer, stations: StationSummary[]): NamedSummary[] =>
  stations.map(station => ({ ...station, ...names(station.id) })).toSorted(byName);
