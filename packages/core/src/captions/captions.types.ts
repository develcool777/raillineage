/**
 * A change's status sample, as its caption draws it beside what happened: a line opening to a station
 * (`opens`), a line in service (`service`), a line paused, faded under its ‖ (`paused`), a line gone
 * grey (`gone`), a name changing (`renamed`), and a plan's line, dashed (`planned`).
 */
export type ChangeGlyph = 'opens' | 'service' | 'paused' | 'gone' | 'renamed' | 'planned';

/** Where a caption is shown, which sets its size: the site, a phone, the video, its Short. */
export type CaptionSize = 'site' | 'phone' | 'video' | 'short';
