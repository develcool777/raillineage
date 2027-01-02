import { describe, expect, test, vi } from 'vitest';
import { chromeWith, FRAME } from '@test/support/chrome.utils';
import { DRAWN_TIMEOUT_MS, OPEN_TIMEOUT_MS, WARM_UP_SECONDS } from '~/node/chrome/chrome.constants';
import { StudioChrome } from '~/node/chrome/chrome.service';
import type { ChromeSetup } from '~/node/chrome/chrome.types';
import { installRecordingClock } from '~/node/chrome/chrome.utils';
import type { SoundCue } from '~/node/chrome/page.types';

/** A page's address. */
const ADDRESS = 'http://localhost:5181/kyiv/thumbnail';

/** Frames a second: few, so the warm-up takes no time. */
const FPS = 4;

/** A window of the thumbnail's size, on a fresh profile. */
const SETUP: ChromeSetup = { viewport: { width: 512, height: 288, scale: 7.5 }, profile: null };

/** A sentence a video asks to be said as it starts. */
const SENTENCE: SoundCue = { atMs: 0, says: 'A network a century old.', loudness: -20 };

describe('StudioChrome', () => {
  test('starts Chrome as set up, its page on the clock only it moves each time it loads, its live connections to the server cut', async () => {
    const { launch, seen } = chromeWith();
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    expect(seen.setups).toEqual([SETUP]);
    expect(seen.timeouts).toEqual([OPEN_TIMEOUT_MS]);
    expect(seen.initScripts).toEqual([{ content: `(${installRecordingClock.toString()})(window);` }]);
    // The dev server's, which tells a page to load again when a file changes, among them.
    expect(seen.socketsCut.map(cuts => cuts(new URL('ws://localhost:5181/')))).toEqual([true]);
    expect(seen.pagesOpened).toBe(0);
  });

  test('opens a page of its own in a Chrome that starts with none', async () => {
    const { launch, seen } = chromeWith({ blank: true, still: true });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.load(ADDRESS, FPS);
    expect(seen.pagesOpened).toBe(1);
    expect(seen.loads).toEqual([ADDRESS]);
  });

  test('loads a still until it is ready, and a little more, each frame drawn, and takes its picture, the whole window at its scale, in the format and quality asked, nothing started', async () => {
    const { launch, seen } = chromeWith({ still: true, readyAfter: 3, drawnAfter: 2 });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.load(ADDRESS, FPS);
    await chrome.start();
    await expect(chrome.frame('jpeg', 92)).resolves.toEqual(FRAME);
    await expect(chrome.frame('webp', 85)).resolves.toEqual(FRAME);
    expect(seen.frameTimes).toEqual(Array.from({ length: 3 + WARM_UP_SECONDS * FPS }, () => 1000 / FPS));
    const window = { x: 0, y: 0, width: 512, height: 288, scale: 7.5 };
    expect(seen.shotOptions).toEqual([
      { format: 'jpeg', quality: 92, clip: window, captureBeyondViewport: false },
      { format: 'webp', quality: 85, clip: window, captureBeyondViewport: false },
    ]);
    expect(seen.shotsUndrawn).toBe(0);
    expect(seen.starts).toBe(0);
    await expect(chrome.state()).resolves.toBe('ready');
    await expect(chrome.sounds()).resolves.toEqual([]);
  });

  test('starts a video once it is ready and warmed up, and gives what it asked to be heard once it is over', async () => {
    const { launch, seen } = chromeWith({ playsFor: 500, sounds: [SENTENCE] });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.load(ADDRESS, FPS);
    await chrome.start();
    expect(seen.framesWhenStarted).toEqual([2 + WARM_UP_SECONDS * FPS]);
    await expect(chrome.state()).resolves.toBe('playing');
    await chrome.step(500);
    await expect(chrome.state()).resolves.toBe('done');
    await expect(chrome.sounds()).resolves.toEqual([SENTENCE]);
  });

  test('loads a page that has no handle until its app puts one on it, a few frames after its document', async () => {
    const { launch, seen } = chromeWith({ still: true, mountsAfter: 2, readyAfter: 3 });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.load(ADDRESS, FPS);
    expect(seen.frameTimes).toHaveLength(3 + WARM_UP_SECONDS * FPS);
    await expect(chrome.state()).resolves.toBe('ready');
  });

  test('takes a frame that is never drawn as it stands, once it has waited as long as a frame may', async () => {
    // Each look at the time is a frame's whole wait on from the last.
    let clock = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      const now = clock;
      clock += DRAWN_TIMEOUT_MS;
      return now;
    });
    const { launch, seen } = chromeWith({ drawnAfter: Infinity });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.step(16);
    await expect(chrome.frame('jpeg', 92)).resolves.toEqual(FRAME);
    expect(seen.shotsUndrawn).toBe(1);
  });

  test('says what the page throws, as it throws it', async () => {
    const { launch, throwInPage } = chromeWith();
    const pageError = vi.fn();
    const chrome = new StudioChrome({ pageError, launch });
    await chrome.open(SETUP);
    throwInPage('WebGL2 is not supported');
    expect(pageError).toHaveBeenCalledWith('WebGL2 is not supported');
  });

  test('moves the clock no further once asked to stop', async () => {
    let stop = false;
    const { launch, seen } = chromeWith();
    const chrome = new StudioChrome({ pageError: vi.fn(), stopped: () => stop, launch });
    await chrome.open(SETUP);
    await chrome.step(16);
    stop = true;
    await expect(chrome.step(16)).rejects.toThrow('cancelled');
    expect(seen.frameTimes).toEqual([16]);
  });

  test('says so of a page that never gets ready', async () => {
    let clock = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const { launch } = chromeWith({
      readyAfter: Infinity,
      onFrame: () => {
        clock += OPEN_TIMEOUT_MS / 2;
      },
    });
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await expect(chrome.load(ADDRESS, FPS)).rejects.toThrow(`the page never got ready: ${ADDRESS}`);
  });

  test('says so of a page that loads again by itself, once it is asked for its next frame', async () => {
    const { launch, reload } = chromeWith();
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.open(SETUP);
    await chrome.load(ADDRESS, FPS);
    reload();
    await expect(chrome.step(16)).rejects.toThrow('the page loaded again by itself, so what it showed is gone: start again');
  });

  test('closes Chrome, if it started, and has no page after it', async () => {
    const { launch, seen } = chromeWith();
    const chrome = new StudioChrome({ pageError: vi.fn(), launch });
    await chrome.close();
    await chrome.open(SETUP);
    await chrome.close();
    expect(seen.closes).toBe(1);
    await expect(chrome.frame('jpeg', 92)).rejects.toThrow('Missing the page: open Chrome first');
  });
});
