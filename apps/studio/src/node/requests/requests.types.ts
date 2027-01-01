import type { RecordingJobs } from '../jobs/jobs.service.ts';
import type { Voice } from '../voice/voice.service.ts';

/** Where the video's pages ask the dev server for the recorder and the voice: the app's routes. */
export type RecorderRoutes = {
  /** Where a recording is started, asked how it goes and stopped (`recorderAnswerOf`). */
  record: string;
  /** Where each of its sentences is asked said (`voiceAnswerOf`). */
  voice: string;
  /** Where a city's videos are asked for, then the city's id (`projectsAnswerOf`). */
  projects: string;
};

/** Where the data is kept, for a city's videos: the cities' folder and the videos', each the data's own unless given. */
export type DataFolders = { cities?: string; videos?: string };

/** What the dev server carries the pages' requests to: the app's. */
export type RecorderServed = {
  /** The recordings it runs, one at a time. */
  jobs: RecordingJobs;
  /** The voice that says their sentences. */
  voice: Voice;
};
