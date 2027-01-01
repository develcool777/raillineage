import { RecordingJobs } from '@raillineage/video/jobs.service';
import { recorderAnswerOf, voiceAnswerOf } from '@raillineage/video/requests.utils';
import { Voice } from '@raillineage/video/voice.service';
import { addDevServerHandler, defineNuxtModule } from 'nuxt/kit';
import { RECORD_ROUTE } from '../src/features/video/record/record.constants';
import { VOICE_ROUTE } from '../src/features/video/voice/voice.constants';

/**
 * The video page's recorder, under `pnpm dev` only, as the video pages are: at `RECORD_ROUTE`, `GET` how
 * it goes, `POST` a video to record, and `DELETE` to stop it (`recorderAnswerOf`); at `VOICE_ROUTE`,
 * `POST` its sentences, for how long each takes to say (`voiceAnswerOf`). It only carries requests to
 * `@raillineage/video`: to its `RecordingJobs`, which runs the recordings, a recording a process of its
 * own, so a restart of the dev server stops none; and to its `Voice`, which says each sentence once and
 * keeps it, so the recording finds it said. The built site has none of it.
 */
export default defineNuxtModule({
  meta: { name: 'video-recorder' },
  setup: (_options, nuxt) => {
    if (!nuxt.options.dev) return;
    const jobs = new RecordingJobs();
    const voice = new Voice();
    // Written to Nuxt's own server API (`nuxt`): a web request in, a web response out, whichever server
    // Nuxt runs them on.
    addDevServerHandler({ route: RECORD_ROUTE, handler: { nuxt: event => recorderAnswerOf(jobs, event.req, RECORD_ROUTE) } });
    addDevServerHandler({ route: VOICE_ROUTE, handler: { nuxt: event => voiceAnswerOf(voice, event.req, VOICE_ROUTE) } });
  },
});
