import type { NetworkIndex } from './index.service';
import type { Timeline } from './timeline.service';

/** What a change's facts are worked out from: the network and its timeline. */
export type ChangeContext = {
  index: NetworkIndex;
  timeline: Timeline;
};
