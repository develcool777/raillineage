import type { Names } from '@raillineage/engine/facts.types';
import type { MapText } from '@raillineage/renderer/transitMap.types';
import type { NameLead } from './names.types';
import { namesLed } from './names.utils';

/**
 * The words a map draws, as an app gives them to it (`MapProps.text`): each station named with the
 * name it shows first leading. Made once for a page and kept, as the map acts on a new text by drawing
 * every label again.
 *
 * @param lead - Which of a station's names leads on the page.
 * @returns The map's text.
 */
export const mapTextOf = (lead: NameLead): MapText => ({ names: (names: Names) => namesLed(names, lead) });
