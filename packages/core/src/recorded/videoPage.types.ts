/**
 * The contract between a page the studio's Chrome draws and the Chrome, on the page's `window`: its clock,
 * which the Chrome installs before the page's scripts run (`installRecordingClock`), and the page's handle,
 * which the page offers once mounted (`useRecordedPage`). Both apps keep a side of it for a page of theirs, the
 * studio for its video and its thumbnail (`apps/studio/src/features/video/`), the site for its explorer
 * (`apps/site/src/features/explorer/`), so it is core's; the Chrome, the studio's Node side's
 * (`apps/studio/src/node/chrome/`), takes a page's frames once it is drawn, the recorder every frame of a video
 * from `start` until `done`, and what it asks to be heard, the thumbnail one frame of a still, and knows no
 * more of it.
 */

/** The clock a page under recording runs on: moved only by the recorder, a frame at a time. */
export type RecorderClock = {
  /**
   * Moves the clock on and runs the frames the page asked for.
   *
   * @param milliseconds - How far; 0 runs them at the same time, for what arrived meanwhile.
   */
  advance: (milliseconds: number) => void;
};

/** Where a page is: loading, ready to start, playing, or over, all of it shown. */
export type VideoPageState = 'loading' | 'ready' | 'playing' | 'done';

/** One partial of a tone: a sine at a frequency, Hz, gliding to another over the tone's length if `toHz` says, at a level, 0 to 1. */
export type TonePartial = { hz: number; toHz?: number; level: number };

/**
 * A sound as a page asks for it: its partials summed, under one envelope, rising over `attackMs`, held
 * at its full level over `holdMs` if it says (a sound that lasts as long as what it goes with), and
 * dying away over `releaseMs` (to a thousandth, -60 dB). Said as data, so the recorder makes it the same
 * on every take, and knows nothing of what it means.
 */
export type Tone = { partials: TonePartial[]; attackMs: number; holdMs?: number; releaseMs: number };

/**
 * A tone to be heard in the video: as loud as it is heard at its loudest, dB, A-weighted (as a sound
 * meter hears, the ear's own curve, against a sine at 1 kHz at full scale, 0 dB), from a time, ms since
 * the page was started, on its clock. How loud, not at what gain: a low note at the gain of a high one is
 * heard quieter, so the recorder works its gain out from its partials (`gainOf`).
 */
export type ToneCue = { atMs: number; tone: Tone; loudness: number };

/**
 * A sentence to be said in the video, in its voice (`Voice`), from a time on the page's clock: as loud
 * as it is heard on average, dB, against a sine at full scale (speech lies where the ear's curve is
 * near flat, so its level is as heard, as a tone's is), the page's tones lowered under it
 * (`VOICE_DUCK`). Said as words: the recorder says them, and knows nothing of what they mean.
 */
export type SpokenCue = { atMs: number; says: string; loudness: number };

/**
 * How loud the music under the video is (`--music`), from a time on the page's clock until the next:
 * a share of the track's own level, 0 to 1, reached over `MUSIC_RAMP_MS`. The page asks for it by the
 * part it plays, so the music holds one level through a part rather than moving with each sound in it;
 * the recorder knows nothing of what a part is.
 */
export type MusicCue = { atMs: number; music: number };

/** What a page asks to be heard in the video: a tone, a sentence said, or how loud the music is. */
export type SoundCue = ToneCue | SpokenCue | MusicCue;

/**
 * What a page offers the Chrome that draws it: where it is, how to start it once `ready`, when a frame can be
 * taken, and what it asks to be heard. A still plays nothing: it is ready once all of it can be drawn, and has
 * no `start`.
 */
export type VideoPageHandle = {
  state: () => VideoPageState;
  start?: () => void;
  /**
   * Whether what the page shows now is drawn. Asked with the clock held, so it says nothing of motion: a
   * move or a pulse under way finishes only as the clock moves.
   */
  drawn: () => boolean;
  /** Every sound it has asked for since it was started, read once it is over; a page with none has no sound. */
  sounds?: () => SoundCue[];
};

/** A page's window under recording: the recorder's clock, and the page's handle. */
export type RecordedWindow = {
  raillineageRecorder?: RecorderClock;
  raillineageVideo?: VideoPageHandle;
};
