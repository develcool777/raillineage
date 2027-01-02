import { setTimeout as sleep } from 'node:timers/promises';
import type { BrowserContext } from 'playwright-core';
import { type Mock, vi } from 'vitest';
import type { ChromeLauncher, ChromeSetup } from '~/node/chrome/chrome.types';
import { drawnOnceHeld } from '~/node/chrome/chrome.utils';
import type { PageHandle, PageState, RecordedWindow, SoundCue } from '~/node/chrome/page.types';

/** A frame's picture, as the stand-in page takes it. */
export const FRAME = Buffer.from('frame');

/** What was done to a stand-in Chrome and its page, in order. */
type ChromeSeen = {
  /** How it was started, each time. */
  setups: ChromeSetup[];
  /** Pages opened in it, where it started with none. */
  pagesOpened: number;
  /** The page's timeouts set, ms. */
  timeouts: number[];
  /** What was run in the page before its own scripts. */
  initScripts: unknown[];
  /** The addresses it loaded. */
  loads: string[];
  /** How many times it was started. */
  starts: number;
  /** Each frame's time, ms, as its clock was moved on. */
  frameTimes: number[];
  /** Pictures taken. */
  shots: number;
  /** Pictures taken before the page said it was drawn. */
  shotsUndrawn: number;
  /** How each picture was asked of Chrome (`Page.captureScreenshot`). */
  shotOptions: unknown[];
  /** How long the page had played as each picture was taken, ms. */
  shotsAt: number[];
  /** How many frames had run as it was started, each time. */
  framesWhenStarted: number[];
  /** How many times Chrome was closed. */
  closes: number;
  /** Which of its live connections to the server were cut, each time: whether one to an address is. */
  socketsCut: ((url: URL) => boolean)[];
};

/** A stand-in Chrome, what starts it, what was done to it, and its page loading again or throwing by itself. */
type StandInChrome = {
  context: BrowserContext;
  launch: Mock<ChromeLauncher>;
  seen: ChromeSeen;
  reload: () => void;
  throwInPage: (message: string) => void;
};

/**
 * A Chrome with a page of the studio's in it, on the clock only the studio's Chrome moves (`StudioChrome`): it
 * loads for some frames, its handle on it once its app has mounted, then is ready; a video, started, plays for as
 * long as it plays, and a still has nothing to start; each frame is drawn once asked enough times.
 *
 * @param behaviour - How it goes.
 * @param behaviour.readyAfter - How many frames it loads for.
 * @param behaviour.mountsAfter - How many frames a load runs before its app puts its handle on the page: none
 * unless said, the handle on it from the first.
 * @param behaviour.playsFor - How long it plays, ms, once started; for ever if not said.
 * @param behaviour.still - Whether it is a still, with no start: a video unless said.
 * @param behaviour.drawnAfter - How many times it is asked after each frame before it is drawn.
 * @param behaviour.onFrame - What else a frame moves.
 * @param behaviour.shotMs - How long a picture takes, ms.
 * @param behaviour.picture - What a picture is: a few bytes unless said.
 * @param behaviour.sounds - The sounds it asks for; none, with no way to ask, unless said.
 * @param behaviour.fails - The error it fails to load with, if it does.
 * @param behaviour.blank - Whether Chrome starts with no page, so one is opened: it starts with one unless said.
 * @returns Chrome, what starts it (the setups it is started with in `seen`), what was done to its page, and
 * the page loading again, or throwing an error, by itself.
 */
export const chromeWith = ({
  readyAfter = 2,
  mountsAfter = 0,
  playsFor = Infinity,
  still = false,
  drawnAfter = 0,
  onFrame = () => {},
  shotMs = 0,
  picture = FRAME,
  sounds = undefined as SoundCue[] | undefined,
  fails = undefined as Error | undefined,
  blank = false,
} = {}): StandInChrome => {
  const seen: ChromeSeen = {
    setups: [],
    pagesOpened: 0,
    timeouts: [],
    initScripts: [],
    loads: [],
    starts: 0,
    frameTimes: [],
    shots: 0,
    shotsUndrawn: 0,
    shotOptions: [],
    shotsAt: [],
    framesWhenStarted: [],
    closes: 0,
    socketsCut: [],
  };
  let state: PageState = 'loading';
  let framesLoading = 0;
  let playedMs = 0;
  let timesAsked = 0;
  const start = () => {
    seen.starts += 1;
    seen.framesWhenStarted.push(seen.frameTimes.length);
    state = 'playing';
  };
  const handle: PageHandle = {
    state: () => state,
    ...(!still && { start }),
    drawn: () => {
      timesAsked += 1;
      return timesAsked > drawnAfter;
    },
    ...(sounds && { sounds: () => sounds }),
  };
  const scope: RecordedWindow = {
    raillineageRecorder: {
      advance: milliseconds => {
        if (milliseconds === 0) return;
        seen.frameTimes.push(milliseconds);
        timesAsked = 0;
        onFrame();
        framesLoading += 1;
        if (framesLoading >= mountsAfter) scope.raillineagePage = handle;
        if (state === 'loading' && framesLoading >= readyAfter) state = 'ready';
        if (state !== 'playing') return;
        playedMs += milliseconds;
        if (playedMs >= playsFor) state = 'done';
      },
    },
    raillineagePage: handle,
  };
  vi.stubGlobal('window', scope);
  const listeners = new Map<string, (payload?: unknown) => void>();
  const page = {
    setDefaultTimeout: (milliseconds: number) => {
      seen.timeouts.push(milliseconds);
    },
    on: (event: string, listener: (payload?: unknown) => void) => {
      listeners.set(event, listener);
    },
    routeWebSocket: (cuts: (url: URL) => boolean) => {
      seen.socketsCut.push(cuts);
      return Promise.resolve();
    },
    addInitScript: (script: unknown) => {
      seen.initScripts.push(script);
      return Promise.resolve();
    },
    goto: (url: string) => {
      seen.loads.push(url);
      if (fails) return Promise.reject(fails);
      listeners.get('domcontentloaded')?.();
      // A new document: its app puts its handle on it as it mounts.
      if (mountsAfter > 0) delete scope.raillineagePage;
      state = 'loading';
      framesLoading = 0;
      playedMs = 0;
      return Promise.resolve();
    },
    evaluate: (script: string | ((argument?: unknown) => unknown), argument?: unknown) => {
      if (typeof script !== 'string') return Promise.resolve(script(argument));
      // The one thing the studio's Chrome runs in the page as text.
      if (script !== `(${drawnOnceHeld.toString()})(window)`) throw new Error(`what is this? ${script}`);
      return Promise.resolve(drawnOnceHeld(scope));
    },
  };
  /** Chrome's own session with the page, which takes its pictures. */
  const session = {
    send: async (method: string, options: unknown) => {
      if (method !== 'Page.captureScreenshot') throw new Error(`what is this? ${method}`);
      seen.shots += 1;
      seen.shotOptions.push(options);
      seen.shotsAt.push(playedMs);
      if (timesAsked <= drawnAfter) seen.shotsUndrawn += 1;
      await sleep(shotMs);
      return { data: picture.toString('base64') };
    },
  };
  let opened = !blank;
  const context = {
    pages: () => (opened ? [page] : []),
    newPage: () => {
      seen.pagesOpened += 1;
      opened = true;
      return Promise.resolve(page);
    },
    newCDPSession: (sessionPage: unknown) => {
      if (sessionPage !== page) throw new Error('a session with another page');
      return Promise.resolve(session);
    },
    close: () => {
      seen.closes += 1;
      return Promise.resolve();
    },
  } as unknown as BrowserContext;
  const launch = vi.fn<ChromeLauncher>(setup => {
    seen.setups.push(setup);
    return Promise.resolve(context);
  });
  /** The page loading again by itself, as a dev server has it when a file it serves changes. */
  const reload = () => {
    listeners.get('domcontentloaded')?.();
  };
  /**
   * The page throwing an error of its own.
   *
   * @param message - What it says.
   */
  const throwInPage = (message: string) => {
    listeners.get('pageerror')?.(new Error(message));
  };
  return { context, launch, seen, reload, throwInPage };
};
