import type { Names, StationSummary } from '@raillineage/network/facts.types';
import type { StationId } from '@raillineage/schema/network.types';

/**
 * A station's names as the app shows them, by its id: the network answers with ids, and every list,
 * panel and caption names its stations through one of these, made from the facts at the moment shown
 * (`stationNamerOf`).
 */
export type StationNamer = (station: StationId) => Names;

/** A station by its id and its names as shown. */
export type NamedStation = Names & { id: StationId };

/** A station on the map, named, as a search and the Stations list hold it. */
export type NamedSummary = StationSummary & Names;
