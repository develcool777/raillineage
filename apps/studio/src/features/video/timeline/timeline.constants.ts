import type { VideoPart } from '@raillineage/parser/video.types';

/** What the timeline calls each part of a video. */
export const CLIP_LABELS: Record<VideoPart, string> = {
  title: 'Title',
  history: 'History',
  today: 'Whole network',
  numbers: 'Numbers',
  plan: 'Plan',
  finale: 'Whole network',
  end: 'End card',
  outro: 'Outro',
};
