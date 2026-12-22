import type { ChangeInfo } from '@raillineage/network/facts.types';

/**
 * How a change is marked wherever it is listed: an opening (a line or a station opening, or back after
 * a spell, or a line taking its own colour), a closure (for good, or for a spell), or a rename.
 */
export type ChangeMark = 'opening' | 'closure' | 'rename';

/**
 * A change's status sample, as its caption draws it beside what happened: a line opening to a station
 * (`opens`), a line in service (`service`), a line paused, faded under its ‖ (`paused`), a line gone
 * grey (`gone`), a name changing (`renamed`), and a plan's line, dashed (`planned`).
 */
export type ChangeGlyph = 'opens' | 'service' | 'paused' | 'gone' | 'renamed' | 'planned';

/** Where a caption is shown, which sets its size: the site, a phone, the video, its Short. */
export type CaptionSize = 'site' | 'phone' | 'video' | 'short';

/**
 * A change named, as the app shows it wherever it lists or captions one (`namedChangeOf`): its line,
 * what it happened to, and the stations it opens, each as it was called then, by the name the page leads with.
 */
export type NamedChange = ChangeInfo & {
  /** Its line's name: "Red line". */
  lineName: string;
  /** What it happened to: "<station> – <station>", "<station>", "<old name> → <new name>", or the data's words. */
  title: string;
  /** The stations it opens, named, in the order they appear. */
  stationNames: string[];
};

/** The changes of one decade, under its heading. */
export type ChangeGroup = {
  /** "1930s", or "Plan" for a plan's. */
  decade: string;
  changes: NamedChange[];
};
