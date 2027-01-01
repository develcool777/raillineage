import type { Names } from '@raillineage/engine/facts.types';
import type { NameLead } from './names.types';

/**
 * Something named, its names in the order they are shown: English first, or the first of the other
 * languages first and English last. A name with none in another language reads the same either way.
 *
 * @param named - A station's, a line's or a plan's names, English first, as the engine gives them, and whatever else it is.
 * @param lead - Which leads.
 * @returns It, the name leading as `name`.
 */
export const namesLed = <Named extends Names>(named: Named, lead: NameLead): Named => {
  const [local, ...rest] = named.otherNames;
  return lead === 'english' || local === undefined ? named : { ...named, name: local, otherNames: [...rest, named.name] };
};
