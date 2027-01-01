import type { NamedChange } from '@raillineage/core/changes.types';

/**
 * How a change is marked wherever it is listed: an opening (a line or a station opening, or back after
 * a spell, or a line taking its own colour), a closure (for good, or for a spell), or a rename.
 */
export type ChangeMark = 'opening' | 'closure' | 'rename';

/** The changes of one decade, under its heading. */
export type ChangeGroup = {
  /** "1930s", or "Plan" for a plan's. */
  decade: string;
  changes: NamedChange[];
};
