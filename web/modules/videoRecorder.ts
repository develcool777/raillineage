import { RecordingJobs } from '@raillineage/video/jobs.service';
import { recorderAnswerOf } from '@raillineage/video/requests.utils';
import { addDevServerHandler, defineNuxtModule } from 'nuxt/kit';
import { RECORD_ROUTE } from '../src/features/video/record/record.constants';

/**
 * The video page's recorder, under `pnpm dev` only, as the video pages are: at `RECORD_ROUTE`, `GET` how
 * it goes, `POST` a video to record, and `DELETE` to stop it, answered by `recorderAnswerOf`. It only
 * carries requests to `@raillineage/video`'s `RecordingJobs`, which runs the recordings: a recording is
 * a process of its own, so a restart of the dev server stops none. The built site has none of it.
 */
export default defineNuxtModule({
  meta: { name: 'video-recorder' },
  setup: (_options, nuxt) => {
    if (!nuxt.options.dev) return;
    const jobs = new RecordingJobs();
    // Written to Nuxt's own server API (`nuxt`): a web request in, a web response out, whichever server
    // Nuxt runs it on.
    addDevServerHandler({ route: RECORD_ROUTE, handler: { nuxt: event => recorderAnswerOf(jobs, event.req, RECORD_ROUTE) } });
  },
});
