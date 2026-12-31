import type { RecordingJobs } from '../jobs/jobs.service.ts';
import type { Voice } from '../voice/voice.service.ts';

/** Where the video's pages ask the dev server for the recorder and the voice: the app's routes. */
export type RecorderRoutes = {
  /** Where a recording is started, asked how it goes and stopped (`recorderAnswerOf`). */
  record: string;
  /** Where its sentences are asked how long each takes to say (`voiceAnswerOf`). */
  voice: string;
};

/** What the dev server carries the pages' requests to: the app's. */
export type RecorderServed = {
  /** The recordings it runs, one at a time. */
  jobs: RecordingJobs;
  /** The voice that says their sentences. */
  voice: Voice;
};
