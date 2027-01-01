import type { Station } from '@raillineage/parser/network.types';
import { entriesOf } from '@raillineage/utils/collection.utils';
import type { NameLead, Names } from '../facts/facts.types';

/**
 * Something's names as the app writes them: its English name, then its names in other languages, by
 * language code, but those the same as its English name.
 *
 * @param named - A station, a former name, a line or a plan.
 * @returns Its names.
 */
export const namesOf = (named: Pick<Station, 'name' | 'names'>): Names => {
  const otherNames = entriesOf(named.names ?? {})
    .toSorted(([first], [second]) => first.localeCompare(second))
    .map(([, name]) => name)
    .filter(name => name !== named.name);
  return { name: named.name, otherNames };
};

/**
 * Something named, its names in the order they are shown: English first, or the first of the other
 * languages first and English last. A name with none in another language reads the same either way.
 *
 * @param named - A station's, a line's or a plan's names, English first, and whatever else it is.
 * @param lead - Which leads.
 * @returns It, the name leading as `name`.
 */
export const namesLed = <Named extends Names>(named: Named, lead: NameLead): Named => {
  const [local, ...rest] = named.otherNames;
  return lead === 'english' || local === undefined ? named : { ...named, name: local, otherNames: [...rest, named.name] };
};
