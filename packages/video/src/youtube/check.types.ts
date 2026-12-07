/** A recording checked as YouTube streams it at 1080p: which, how much of it, and where what it finds goes. */
export type YouTubeCheck = {
  /** The video checked. */
  video: string;
  /** Where the check starts in it, seconds. */
  from: number;
  /** How long a part of it is checked, seconds; `null` for the rest of it. */
  seconds: number | null;
  /** The folder its findings are written in: YouTube's copy, the scores, the worst moments' pictures. */
  out: string;
};

/** What a check needs to know of a video, as ffprobe reads it. */
export type VideoFacts = {
  /** Its width, pixels. */
  width: number;
  /** Its height, pixels. */
  height: number;
  /** Its frames a second. */
  fps: number;
};

/** A frame's size, pixels. */
export type FrameSize = { width: number; height: number };

/** How alike one frame of YouTube's copy is to the recording's. */
export type FrameScore = {
  /** Where the frame is in the video, seconds. */
  seconds: number;
  /** SSIM, 0 to 1: 1 the same picture. */
  similarity: number;
};

/** What a check finds. */
export type CheckFindings = {
  /** The frames' similarity, on average. */
  average: number;
  /** The share of frames smeared (below `SMEARED_SIMILARITY`), 0 to 1. */
  smeared: number;
  /** The least alike moments, worst first, each apart from the others. */
  worst: FrameScore[];
};

/** What a `YouTubeChecker` is made with. */
export type CheckerOptions = {
  /** What it says as it goes. */
  report: (line: string) => void;
  /** Where ffmpeg is: the first of `FFMPEG_LOCATIONS` that has it, unless a test gives a stand-in; ffprobe beside it. */
  ffmpeg?: string;
};
