import type { Station } from '@raillineage/parser/network.types';
import { entriesOf } from '@raillineage/utils/collection.utils';
import type { Names } from '../facts/facts.types';

/**
 * Something's names as the engine gives them: its English name, then its names in other languages, by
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
