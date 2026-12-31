import type { RecordedWindow } from '@raillineage/core/videoPage.types';
import type { BrowserContext } from 'playwright-core';
import type { Voice } from '../voice/voice.service.ts';

/** The page a video is made of: the one made for it, or the explorer as anyone sees it. */
export type RecordedPageKind = 'video' | 'explorer';

/** What one video records: which page, how big, how smooth, for how long at most, and where it goes. */
export type Recording = {
  /** The city, by its id in the address (`kyiv`). */
  city: string;
  /** Which of its pages. */
  page: RecordedPageKind;
  /** Played through once first, no frame taken, so the take finds every tile in the cache. */
  rehearse: boolean;
  /** Frames a second. */
  fps: number;
  /** The page's size, in its own pixels (CSS's): what it lays out for. The video's is this times `scale`. */
  width: number;
  height: number;
  /** Pixels drawn to each of the page's, each way: 2 draws it as a Retina screen does, the video twice the page's size (1920 × 1080 into 4K). */
  scale: number;
  /** The longest it runs, seconds: it ends with the playback before then. */
  seconds: number;
  /** Where the app is served. */
  origin: string;
  /** More of the page's address (`mapOnly=1&speed=2`), or empty. */
  query: string;
  /** The MP4 written. */
  out: string;
  /** Where how far it has got is written as it goes (`RecordingStatus`, as JSON), for whatever started it to read; `null` for nowhere. */
  status: string | null;
  /** Music to lie under the page's sounds, a file ffmpeg reads; `null` for none. */
  music: string | null;
};

/** How far a recording has got: Chrome starting, the page played through first, its frames taken, the video written; or over, and how. */
export type RecordingPhase = 'starting' | 'rehearsing' | 'recording' | 'encoding' | 'done' | 'failed' | 'cancelled';

/** A recording as its status file says it, rewritten as it goes (`Recording.status`). */
export type RecordingStatus = {
  /** The recorder's process. */
  pid: number;
  /** The city, by its id in the address. */
  city: string;
  /** The MP4 it writes. */
  out: string;
  phase: RecordingPhase;
  /** How far it has played, seconds of video. */
  seconds: number;
  /** The longest it runs, seconds. */
  limit: number;
  /** What went wrong, once it failed; else `null`. */
  error: string | null;
};

/**
 * The page's globals the recording clock takes over: its time and its frames. A stand-in in tests;
 * the page's `window` when recording.
 */
export type RecordingScope = {
  performance: { now: () => number };
  Date: { now: () => number };
  requestAnimationFrame: (callback: (time: number) => void) => number;
  cancelAnimationFrame: (handle: number) => void;
} & Pick<RecordedWindow, 'raillineageRecorder'>;

/** What the recorder reads of a page's `window` to know a frame is drawn. A stand-in in tests. */
export type DrawnScope = Pick<RecordedWindow, 'raillineageRecorder' | 'raillineageVideo'>;

/** What a `VideoRecorder` is made with. */
export type RecorderOptions = {
  /** What it says as it goes: how far it has got, and what goes wrong in the page. */
  report: (line: string) => void;
  /**
   * Starts the browser the page is recorded in, at the recording's size: the Chrome installed on this
   * machine, with its own profile (`BROWSER_PROFILE`), unless a test gives a stand-in.
   */
  launch?: (recording: Recording) => Promise<BrowserContext>;
  /** Where ffmpeg is: the first of `FFMPEG_LOCATIONS` that has it, unless a test gives a stand-in. */
  ffmpeg?: string;
  /** Says the page's sentences: the videos' own voice (`Voice`, Kokoro), unless a test gives one with a stand-in speaker. */
  voice?: Voice;
};
