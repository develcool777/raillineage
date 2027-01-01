/**
 * Where the studio is served in development, so where its Chrome opens its pages unless a command is given another
 * origin (`--origin`): by `pnpm studio`, which takes its port from here, and no other.
 */
export const STUDIO_ORIGIN = 'http://localhost:5181';

/** Virtual seconds a page runs once it is ready, before its frames are taken: its map drawn, the camera settled. */
export const WARM_UP_SECONDS = 2;

/** Frames a second a still's clock moves at as it loads: a video's, so its map settles as it does in one. */
export const STILL_FPS = 60;

/** Real milliseconds between looks at whether a frame is drawn. */
export const DRAWN_POLL_MS = 16;

/** The longest one frame waits to be drawn, real milliseconds: a tile that never comes is drawn without. */
export const DRAWN_TIMEOUT_MS = 15_000;

/** How long the page may take to open, real milliseconds. */
export const OPEN_TIMEOUT_MS = 60_000;
