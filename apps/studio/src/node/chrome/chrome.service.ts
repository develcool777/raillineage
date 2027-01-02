import { required } from '@raillineage/utils/required.utils';
import { setTimeout as sleep } from 'node:timers/promises';
import { type BrowserContext, type CDPSession, chromium, type Page } from 'playwright-core';
import { DRAWN_POLL_MS, DRAWN_TIMEOUT_MS, OPEN_TIMEOUT_MS, WARM_UP_SECONDS } from './chrome.constants.ts';
import type { ChromeLauncher, ChromeOptions, ChromeSetup, ChromeViewport, FrameFormat } from './chrome.types.ts';
import { drawnOnceHeld, installRecordingClock, launchOptionsOf, untilDrawn } from './chrome.utils.ts';
import type { PageState, RecordedWindow, SoundCue } from './page.types.ts';

/**
 * Starts the Chrome installed on this machine as it is set up (`launchOptionsOf`): on its profile, or on a
 * fresh one, thrown away as it closes.
 *
 * @param setup - The page's window, and the profile.
 * @returns Chrome, with its one page.
 */
const launchChrome: ChromeLauncher = setup => chromium.launchPersistentContext(setup.profile ?? '', launchOptionsOf(setup.viewport));

/**
 * The Chrome the studio draws its pages in, the one installed on this machine, and takes their frames of: each
 * frame of a video (`VideoRecorder`), a thumbnail's one (`ThumbnailShooter`), each of a city's pictures'
 * (`PictureTaker`). Its page runs on a clock only it
 * moves (`installRecordingClock`): a frame is the clock moved on by its time and held there until the page says
 * all of it is drawn, so a slow frame takes longer to take, and comes out as every other does. It knows a page by
 * its handle alone (`PageHandle`): loaded until it says it is ready, started if it plays, drawn, and what it
 * asked to be heard. The page's live connections to the server are cut, so a dev server never has it load again
 * when a file changes; one it loads again all the same is said, as what it showed is gone.
 */
export class StudioChrome {
  /** What it is told and asked as it goes. */
  private readonly options: ChromeOptions;
  /** Starts Chrome. */
  private readonly launch: ChromeLauncher;
  /** Chrome, once started. */
  private context: BrowserContext | null = null;
  /** Its page, once started, the window it is drawn in, and Chrome's own session with it, which takes its frames. */
  private opened: { page: Page; viewport: ChromeViewport; session: CDPSession } | null = null;
  /** Loads of the page asked for, not yet come: a document loaded beyond them is a load nobody asked for. */
  private loadsAsked = 0;
  /** The page loaded again when not asked to: what it showed is gone. */
  private reloaded = false;

  public constructor(options: ChromeOptions) {
    this.options = options;
    this.launch = options.launch ?? launchChrome;
  }

  /**
   * Starts Chrome, with a page that runs on the clock only it moves, each time it loads.
   *
   * @param setup - The page's window, and the profile.
   */
  public async open(setup: ChromeSetup): Promise<void> {
    this.context = await this.launch(setup);
    const page = this.context.pages()[0] ?? (await this.context.newPage());
    page.setDefaultTimeout(OPEN_TIMEOUT_MS);
    page.on('pageerror', error => this.options.pageError(error.message));
    // A document loaded, not the page changing its own address, which it may as it starts.
    page.on('domcontentloaded', () => {
      if (this.loadsAsked > 0) this.loadsAsked -= 1;
      else this.reloaded = true;
    });
    // Its live connections to the server are answered by nothing: a dev server tells a page to load
    // again when a file it serves changes, which would lose what it showed.
    await page.routeWebSocket(
      () => true,
      () => {},
    );
    // Run in the page as written, on its own `window`, before any of its scripts, each time it loads.
    await page.addInitScript({ content: `(${installRecordingClock.toString()})(window);` });
    this.opened = { page, viewport: setup.viewport, session: await this.context.newCDPSession(page) };
  }

  /**
   * Loads a page afresh, and runs it until it is ready, then a little more (`WARM_UP_SECONDS`), its map
   * settled, each frame drawn.
   *
   * @param address - The page.
   * @param fps - Frames a second its clock moves at.
   * @throws {Error} For a page that never gets ready.
   */
  public async load(address: string, fps: number): Promise<void> {
    this.loadsAsked += 1;
    await this.page.goto(address, { waitUntil: 'domcontentloaded' });
    // Its frames run only as the clock moves: moved on until it is ready, then a little more.
    const frameMs = 1000 / fps;
    const deadline = Date.now() + OPEN_TIMEOUT_MS;
    while ((await this.state()) !== 'ready') {
      if (Date.now() > deadline) throw new Error(`the page never got ready: ${address}`);
      await this.step(frameMs);
    }
    for (let frame = 0; frame < WARM_UP_SECONDS * fps; frame++) await this.step(frameMs);
  }

  /** Starts the page playing, once ready: a still plays nothing. */
  public async start(): Promise<void> {
    await this.page.evaluate(() => (window as RecordedWindow).raillineagePage?.start?.());
  }

  /**
   * Where the page is, as its handle says.
   *
   * @returns Where it is, or `null` before it has a handle.
   */
  public state(): Promise<PageState | null> {
    return this.page.evaluate(() => (window as RecordedWindow).raillineagePage?.state() ?? null);
  }

  /**
   * Moves the page's clock on by one frame, then holds it there until the page says all of it is drawn:
   * asked with the clock held, so what the page waits on is what comes by itself, its tiles, never what
   * only the clock can finish.
   *
   * @param milliseconds - The frame's time; 0 for the moment it stands at, drawn.
   * @throws {Error} Once asked to stop, or for a page that loaded again by itself.
   */
  public async step(milliseconds: number): Promise<void> {
    if (this.options.stopped?.() === true) throw new Error('cancelled');
    if (this.reloaded) throw new Error('the page loaded again by itself, so what it showed is gone: start again');
    await this.page.evaluate(time => (window as RecordedWindow).raillineageRecorder?.advance(time), milliseconds);
    const deadline = Date.now() + DRAWN_TIMEOUT_MS;
    await untilDrawn(
      () => this.page.evaluate(`(${drawnOnceHeld.toString()})(window)`),
      () => sleep(DRAWN_POLL_MS),
      () => Date.now() > deadline,
    );
  }

  /**
   * The page's picture as it stands, the whole window drawn at its scale, as Chrome has drawn it: in a format
   * Playwright takes none in too (WebP), so Chrome is asked for it itself.
   *
   * @param format - Its format.
   * @param quality - Its quality, 0..100.
   * @returns The picture.
   * @throws {Error} Before Chrome has started.
   */
  public async frame(format: FrameFormat, quality: number): Promise<Buffer> {
    const { viewport, session } = this.started;
    const { width, height, scale } = viewport;
    const shot = await session.send('Page.captureScreenshot', { format, quality, clip: { x: 0, y: 0, width, height, scale }, captureBeyondViewport: false });
    return Buffer.from(shot.data, 'base64');
  }

  /**
   * Every sound the page asked for, as its handle says once it is over.
   *
   * @returns Its sounds: none for a page that asks for none.
   */
  public sounds(): Promise<SoundCue[]> {
    return this.page.evaluate(() => (window as RecordedWindow).raillineagePage?.sounds?.() ?? []);
  }

  /** Closes Chrome, if it started, and its page with it. */
  public async close(): Promise<void> {
    await this.context?.close();
    this.context = null;
    this.opened = null;
  }

  /**
   * The page, once Chrome has started.
   *
   * @returns The page.
   */
  private get page(): Page {
    return this.started.page;
  }

  /**
   * The page, its window and Chrome's session with it, once Chrome has started.
   *
   * @returns Them.
   */
  private get started(): NonNullable<StudioChrome['opened']> {
    return required(this.opened ?? undefined, 'the page: open Chrome first');
  }
}
