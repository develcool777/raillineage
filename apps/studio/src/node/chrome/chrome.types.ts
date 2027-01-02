import type { BrowserContext } from 'playwright-core';
import type { RecordedWindow } from './page.types.ts';

/** The window a page is drawn in: its size in its own pixels (CSS's), what it lays out for, and the pixels drawn to each of them, each way. */
export type ChromeViewport = { width: number; height: number; scale: number };

/** The format a frame is taken in: JPEG, a video's frames and a thumbnail's, or WebP. */
export type FrameFormat = 'jpeg' | 'webp';

/** How Chrome is started: its window, and its profile. */
export type ChromeSetup = {
  viewport: ChromeViewport;
  /**
   * Chrome's profile, kept between runs, its cache the map's tiles (`BROWSER_PROFILE`); `null` for a fresh one,
   * thrown away as it closes, which never waits for a profile another Chrome has open.
   */
  profile: string | null;
};

/** Starts Chrome as it is set up, with its one page: the one installed on this machine (`launchChrome`), or a test's stand-in. */
export type ChromeLauncher = (setup: ChromeSetup) => Promise<BrowserContext>;

/** What a `StudioChrome` is made with. */
export type ChromeOptions = {
  /** Told each error its page throws, as it happens. */
  pageError: (message: string) => void;
  /** Asked before each frame whether to stop: the recording cancelled. Never, unless given. */
  stopped?: () => boolean;
  /** Starts Chrome: the one installed on this machine (`launchChrome`), unless a test gives a stand-in. */
  launch?: ChromeLauncher | undefined;
};

/**
 * The page's globals the recording clock takes over: its time and its frames. A stand-in in tests;
 * the page's `window` when drawn.
 */
export type RecordingScope = {
  performance: { now: () => number };
  Date: { now: () => number };
  requestAnimationFrame: (callback: (time: number) => void) => number;
  cancelAnimationFrame: (handle: number) => void;
} & Pick<RecordedWindow, 'raillineageRecorder'>;

/** What the Chrome reads of a page's `window` to know a frame is drawn. A stand-in in tests. */
export type DrawnScope = Pick<RecordedWindow, 'raillineageRecorder' | 'raillineagePage'>;
