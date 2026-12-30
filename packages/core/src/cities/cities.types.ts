import type { NetworkSummary } from '@raillineage/engine/facts.types';

/** A city the site lists: its id, and its network summed up as the site was built (`modules/cities.ts`). */
export type ListedCity = NetworkSummary & {
  /** The city's id: its folder among the data, and its pages' address (`/<city>/`). */
  id: string;
};

/** A city in the city menu, by its id: its name, what its lines run as below it, how many on the right. */
type CityMenuCity = {
  /** Its name. */
  label: string;
  /** Its id: what picking it gives. */
  value: string;
  /** The brands its lines run under, or that it is a plan, never built. */
  description: string;
  /** How many lines it has, counted ("4 lines"). */
  lines: string;
};

/** An item of the city menu, as `USelectMenu` takes it: a country's name heading its cities, which picks nothing, or a city. */
export type CityMenuItem = CityMenuCity | { type: 'label'; label: string; value?: never };
