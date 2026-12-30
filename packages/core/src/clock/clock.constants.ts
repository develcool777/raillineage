/** The longest a frame moves a clock on, seconds of real time: after a gap in the frames (a tab hidden, a breakpoint), it plays on from where it was. */
export const MAX_FRAME_SECONDS = 0.05;

/** The longest a clock holds a change, its camera there, for the map's tiles, seconds of real time: then its line grows anyway. */
export const MAX_TILE_WAIT_SECONDS = 1.5;
