import type { VideoScene } from '~/features/video/video.types';

/** A beat of a video as its timeline lays it out, where it lines up with the time it plays. */
export type TimelineSpan = {
  /** Its place in the video's script. */
  place: number;
  /** What it shows. */
  scene: VideoScene;
  /** When it starts, seconds into the video. */
  start: number;
  /** Where it starts along the timeline: the share of the video before it, 0 to 1. */
  from: number;
  /** How much of the timeline it takes: its share of the video. */
  share: number;
};
