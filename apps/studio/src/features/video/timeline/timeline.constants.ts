import type { VideoScene } from '~/features/video/video.types';

/** What the timeline calls each scene of a video, along it. */
export const SCENE_LABELS: Record<VideoScene, string> = {
  loading: 'Loading',
  ready: 'Ready',
  title: 'Title',
  history: 'History',
  insights: 'Numbers',
  plan: 'Plan',
  overview: 'Whole network',
  end: 'End card',
  outro: 'Outro',
  done: 'Over',
};
