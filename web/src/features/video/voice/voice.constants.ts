/**
 * Where the video page asks the dev server how long each of its sentences takes to say (`POST`
 * `{ sentences }`, answered `{ seconds }` by sentence): under `pnpm dev` only (`modules/videoRecorder.ts`),
 * which says each in the videos' voice (`@raillineage/video`'s `Voice`) and keeps it for the recording.
 */
export const VOICE_ROUTE = '/_video/voice';

/**
 * How a plan's narration is spaced, seconds: from the plan's start to its first sentence, as its name
 * comes in; a breath between one sentence and the next; and from its last to the plan's end at the
 * soonest, so the words never run into what comes after.
 */
export const NARRATION_GAPS = { lead: 1.5, breath: 0.7, tail: 2 } as const;
