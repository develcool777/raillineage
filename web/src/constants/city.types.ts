import type { NetworkSummary } from '@raillineage/engine/facts.types';

/** A city the site lists: its id, and its network summed up as the site was built (`modules/cities.ts`). */
export type ListedCity = NetworkSummary & {
  /** The city's id: its folder among the data, and its pages' address (`/<city>/`). */
  id: string;
};
