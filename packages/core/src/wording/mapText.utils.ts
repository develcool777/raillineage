import type { Names } from '@raillineage/engine/facts.types';
import type { MapText } from '@raillineage/renderer/transitMap.types';
import type { NameLead } from './names.types';
import { namesLed } from './names.utils';
import { closedSaid, reachedSaid, stationChangeSaid, stationStatusSaid } from './stations.utils';

/**
 * The words a map draws, as an app gives them to it (`MapProps.text`): each station named with the
 * name it shows first leading; what a station is, and what a change does to it; track closed for a
 * spell; how long a reach takes. Made once for a page and kept, as the map acts on a new text by drawing
 * every label again.
 *
 * @param lead - Which of a station's names leads on the page.
 * @returns The map's text.
 */
export const mapTextOf = (lead: NameLead): MapText => ({
  names: (names: Names) => namesLed(names, lead),
  status: stationStatusSaid,
  closed: closedSaid,
  change: stationChangeSaid,
  reached: reachedSaid,
});
