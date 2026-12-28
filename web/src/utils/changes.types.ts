import type { NamedChange } from '@raillineage/core/changes.types';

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

/** The changes of one decade, under its heading. */
export type ChangeGroup = {
  /** "1930s", or "Plan" for a plan's. */
  decade: string;
  changes: NamedChange[];
};
