/** The short side of YouTube's 1080p, pixels: a wide video's height, a Short's width. */
export const YOUTUBE_SHORT_SIDE = 1080;

/**
 * About what YouTube streams 1080p at in VP9, bits a second: at up to 30 frames a second, and above.
 * YouTube publishes no figure, and gives a busy video a little more; these are what its streams carry.
 */
export const YOUTUBE_BITRATES = { upTo30: 2_500_000, above30: 3_500_000 } as const;

/**
 * A frame less like the recording's than this (SSIM) is smeared: its buildings run together, its thin
 * streets fade, a line loses its glow. Judged by eye against a city's video.
 */
export const SMEARED_SIMILARITY = 0.93;

/** How many of the worst moments a check pictures. */
export const WORST_MOMENTS = 3;

/** How far apart the worst moments are, seconds, so that each is another moment, not the next frame of one. */
export const WORST_GAP_SECONDS = 2;

/**
 * libvpx's speed for YouTube's copy, 0 (slowest, best) to 8: 4, as fast as it goes before it is
 * worse than YouTube's own encoder, which spends more time on a video than a check can.
 */
export const VP9_SPEED = 4;

/**
 * The filter that stamps each frame with its count, so the copy's frames and the recording's are paired
 * one for one, never by time: the copy's WebM keeps its times in whole milliseconds, so at 60 frames a
 * second every third frame is stamped a little late and, paired by time, met the recording's frame
 * before it, scored as smeared wherever the picture moved.
 */
export const FRAME_COUNT_STAMPS = 'settb=1,setpts=N';

/** The files a check writes in its folder. */
export const CHECK_FILES = {
  /** YouTube's copy, to watch. */
  copy: 'youtube.webm',
  /** Each frame's similarity, as ffmpeg's `ssim` writes it. */
  scores: 'similarity.log',
  /** The two passes' notes, between them (libvpx adds `-0.log`); removed once the copy is made. */
  passes: 'passes',
} as const;
