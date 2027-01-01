import type { BrowserType } from 'playwright-core';
import { STUDIO_ORIGIN } from './chrome.constants.ts';
import type { ChromeViewport, DrawnScope, RecordingScope } from './chrome.types.ts';

/**
 * Where the studio's pages are served, from a command's `--origin`: the studio's own where none is given
 * (`STUDIO_ORIGIN`).
 *
 * @param text - What was given, if anything.
 * @returns Its origin (`http://localhost:5181`), whatever path followed it.
 * @throws {Error} For anything that is not an address.
 */
export const originOf = (text: string | undefined): string => {
  if (text === undefined) return STUDIO_ORIGIN;
  try {
    return new URL(text).origin;
  } catch (error) {
    throw new Error(`--origin takes an address (${STUDIO_ORIGIN}), not ${text}`, { cause: error });
  }
};

/**
 * Fails at once, and says what to do, when nothing serves the page.
 *
 * @param origin - Where the studio should be served.
 * @throws {Error} When nothing answers there.
 */
export const assertServed = async (origin: string): Promise<void> => {
  try {
    await fetch(origin, { method: 'HEAD' });
  } catch (error) {
    throw new Error(`nothing serves the studio at ${origin}: start it, or give another origin`, { cause: error });
  }
};

/**
 * Puts a page on a clock only the studio's Chrome moves: its time stands still, and the frames it asks for
 * wait, until `raillineageRecorder.advance` moves it on one frame and runs them. A frame can then take as
 * long as it needs to draw and be taken, and a video still plays at an even pace. It is run in the
 * page before any of its own scripts, so it uses nothing from outside itself.
 *
 * @param scope - The page's globals: its `window`.
 */
export const installRecordingClock = (scope: RecordingScope): void => {
  const started = scope.Date.now();
  let elapsed = 0;
  let nextHandle = 1;
  let waiting = new Map<number, (time: number) => void>();
  scope.performance.now = () => elapsed;
  scope.Date.now = () => started + elapsed;
  scope.requestAnimationFrame = callback => {
    const handle = nextHandle++;
    waiting.set(handle, callback);
    return handle;
  };
  scope.cancelAnimationFrame = handle => waiting.delete(handle);
  scope.raillineageRecorder = {
    advance: milliseconds => {
      elapsed += milliseconds;
      // Those asked for while these run wait for the next frame, as in a browser.
      const due = waiting;
      waiting = new Map();
      for (const callback of due.values()) callback(elapsed);
    },
  };
};

/**
 * Draws the page again at the moment it is held at, and says whether that is all of it: the frames it
 * asked for run first, as what came meanwhile is drawn by them or asks for more, and the question is
 * asked in the same turn, so nothing can land between the drawing and the answer. A page with no handle
 * yet has nothing to wait for. Run in the page, so it uses nothing from outside itself.
 *
 * @param scope - The page's globals: its `window`.
 * @returns Whether a frame can be taken.
 */
export const drawnOnceHeld = (scope: DrawnScope): boolean => {
  scope.raillineageRecorder?.advance(0);
  return scope.raillineagePage?.drawn() ?? true;
};

/**
 * Waits for a frame to be drawn, or for as long as a frame may wait.
 *
 * @param drawn - Draws the frame again, saying whether it is whole.
 * @param wait - Waits a little.
 * @param timedOut - Whether the frame has waited as long as it may.
 */
export const untilDrawn = async (drawn: () => Promise<boolean>, wait: () => Promise<unknown>, timedOut: () => boolean): Promise<void> => {
  while (!(await drawn()) && !timedOut()) await wait();
};

/**
 * How Chrome is started to draw a page: the one installed, the page at its size, drawn at its scale, and
 * asking for all the motion there is, whatever the machine's own setting: what rolls in a video
 * follows the preference (`CountingNumber`), and the studio says what it wants. Ctrl+C and a stop
 * signal are the command's own (`cli.ts`): Playwright's would end the process before it could cancel.
 *
 * @param viewport - The page's size, and the pixels drawn to each of its own.
 * @returns The options.
 */
export const launchOptionsOf = (viewport: ChromeViewport): Parameters<BrowserType['launchPersistentContext']>[1] => ({
  channel: 'chrome',
  viewport: { width: viewport.width, height: viewport.height },
  deviceScaleFactor: viewport.scale,
  reducedMotion: 'no-preference',
  handleSIGINT: false,
  handleSIGTERM: false,
});
