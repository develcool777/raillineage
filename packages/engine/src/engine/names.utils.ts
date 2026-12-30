import type { CityLine, CityStation } from '@raillineage/parser/city.types';
import { entriesOf } from '@raillineage/utils/collection.utils';
import type { LineNames, Names } from '../facts/facts.types';

/**
 * Something's names as the engine gives them: its English name, then its names in other languages, by
 * language code, but those the same as its English name.
 *
 * @param named - A station, a former name, a line or a plan.
 * @returns Its names.
 */
export const namesOf = (named: Pick<CityStation, 'name' | 'names'>): Names => {
  const otherNames = entriesOf(named.names)
    .toSorted(([first], [second]) => first.localeCompare(second))
    .map(([, name]) => name)
    .filter(name => name !== named.name);
  return { name: named.name, otherNames };
};

/**
 * A line's names (`LineNames`): its own and its others (`namesOf`), and its full name, the network's, or
 * for a line that stands for those drawn as it (`pseudo`), its own: such a line is a network's name, or a
 * brand's, said as it is.
 *
 * @param line - The line.
 * @returns Its names.
 */
export const lineNamesOf = (line: CityLine): LineNames => ({ ...namesOf(line), fullName: line.fullName ?? (line.pseudo ? line.name : null) });
