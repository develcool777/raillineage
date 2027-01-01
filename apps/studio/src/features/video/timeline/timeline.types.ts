/** A clip of a video as its timeline lays it out, where it lines up with the time it plays. */
export type TimelineSpan = {
  /** Its place among the video's clips. */
  place: number;
  /** What it is called: its part's name (`CLIP_LABELS`). */
  label: string;
  /** When it starts, seconds into the video. */
  start: number;
  /** Where it starts along the timeline: the share of the video before it, 0 to 1. */
  from: number;
  /** How much of the timeline it takes: its share of the video. */
  share: number;
};
