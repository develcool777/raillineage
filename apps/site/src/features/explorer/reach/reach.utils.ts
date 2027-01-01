import type { ReachInfo } from '@raillineage/engine/facts.types';
import type { ReachGroup } from '~/features/explorer/reach/reach.types';

/**
 * A reach's stations by band, every band kept, an empty one too, so the legend reads the same for
 * any start.
 *
 * @param reach - The reach.
 * @returns Its bands, soonest first, each with its stations.
 */
export const reachGroups = (reach: ReachInfo): ReachGroup[] =>
  reach.bands.map((band, position) => ({ band, position, stations: reach.stations.filter(station => station.band === position) }));
