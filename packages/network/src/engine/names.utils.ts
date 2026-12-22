import { entriesOf } from '@raillineage/core/collection.utils';
import type { Station } from '@raillineage/schema/network.types';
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
 * Names in the order they are shown: English first, or the first of the other languages first and
 * English last. A name with none in another language reads the same either way.
 *
 * @param names - The names, English first.
 * @param lead - Which leads.
 * @returns Them, the one leading as `name`.
 */
export const namesLed = (names: Names, lead: NameLead): Names => {
  const [local, ...rest] = names.otherNames;
  return lead === 'english' || local === undefined ? names : { name: local, otherNames: [...rest, names.name] };
};
