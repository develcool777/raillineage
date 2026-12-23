/**
 * Where the video page asks the dev server how long each of its sentences takes to say (`POST`
 * `{ sentences }`, answered `{ seconds }` by sentence): under `pnpm dev` only (`modules/videoRecorder.ts`),
 * which says each in the videos' voice (`@raillineage/video`'s `Voice`) and keeps it for the recording.
 */
export const VOICE_ROUTE = '/_video/voice';

/** How long a change is held past the end of its sentence, seconds: a breath before the next one starts. */
export const VOICE_TAIL_SECONDS = 0.6;
