import type { Theme } from '@raillineage/network/facts.types';

/** The theme a social card is drawn in. */
export const SOCIAL_THEME: Theme = 'dark';

/** Room kept around the track in a preview, CSS pixels. */
export const PREVIEW_PADDING = 18;

/** The deepest a preview zooms, for a network of one short line. */
export const MAX_PREVIEW_ZOOM = 15;

/** How long Chrome may take to draw one preview, ms: tiles come over the network. */
export const PREVIEW_TIMEOUT_MS = 60_000;
