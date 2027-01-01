/**
 * Where the video page asks the studio's dev server for a sentence said (`POST` `{ sentence }`, answered
 * with its samples at the soundtrack's rate, `application/octet-stream`; a refusal as JSON), which the
 * studio's Node side's `recorderPlugin` answers there (`vite.config.ts`, `voiceAnswerOf`): it says it in
 * the videos' voice (`Voice`) and keeps it for the recording.
 */
export const VOICE_ROUTE = '/_video/voice';

/**
 * How what a video says is spaced, seconds: from its clip's start to its first sentence, as the plan's
 * name or its end card comes in; a breath between one sentence and the next; and from its last to the
 * clip's end at the soonest, so the words never run into what comes after.
 */
export const NARRATION_GAPS = { lead: 1.5, breath: 0.7, tail: 2 } as const;
