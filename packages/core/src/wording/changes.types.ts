import type { ChangeInfo } from '@raillineage/engine/facts.types';

/**
 * A change said, as an app shows it wherever it lists or captions one (`namedChangeOf`): what happened
 * and what else is said of it, its line, what it happened to, and the stations it opens, each as it was
 * called then, by the name the page leads with.
 */
export type NamedChange = ChangeInfo & {
  /** What happened, in a word or two: "Opens", "Extended", "Temporarily closed · whole line", "Back in service", "Renamed". */
  kicker: string;
  /** How long, or what else it says: "9 weeks", "after 5 years", "return not announced", "on the Red line and Blue line"; `null` for nothing more. */
  detail: string | null;
  /** Its line's name: "Red line". */
  lineName: string;
  /** What it happened to: "<station> – <station>", "<station>", "<old name> → <new name>", or the data's words. */
  title: string;
  /** The stations it opens, named, in the order they appear. */
  stationNames: string[];
};
