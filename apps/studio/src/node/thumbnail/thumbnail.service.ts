import type { RecordedWindow } from '@raillineage/core/videoPage.types';
import type { City } from '@raillineage/parser/city.types';
import { readCity, readVideos, storedCity } from '@raillineage/parser/stored.utils';
import type { CityVideos } from '@raillineage/parser/video.types';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { type Browser, chromium, type Page } from 'playwright-core';
import { assertServed } from '../recorder/recorder.utils.ts';
import {
  NETWORK_AREA,
  STYLE_ADDRESS,
  THUMBNAIL_CSS,
  THUMBNAIL_PAGE,
  THUMBNAIL_QUALITY,
  THUMBNAIL_SCALE,
  THUMBNAIL_SETTLE_MS,
  THUMBNAIL_TIMEOUT_MS,
  WORDS_FONT_STYLESHEET,
} from './thumbnail.constants.ts';
import type { BasemapStyle, Thumbnail, ThumbnailOptions } from './thumbnail.types.ts';
import { bareStyleOf, framingOf, thumbnailAddressOf, thumbnailNetworkOf, thumbnailVideoOf, wordsLayerOf, wordsOf } from './thumbnail.utils.ts';

/**
 * Takes a video's thumbnail: a city's whole network, today's or with the plan one of its videos ends on built, in
 * the app's own explorer, map only, at 4K, with its words, its video's project's or the city's own, and
 * RailLineage's mark laid over it (`wordsLayerOf`), or the map alone, for a design of its own. The network is fitted to the picture's right
 * side (`NETWORK_AREA`), clear of the words a thumbnail puts on its left; the basemap is bare, land and
 * water only (`bareStyleOf`), and tinted deep navy (`THUMBNAIL_CSS`), so the lines are all that stands
 * out. The framing is the one thing it asks of the city: its network's extent, as its facts frame the
 * explorer's map (`NetworkFacts.extent`), fitted to that side as the explorer, framing for its own panels,
 * would not fit it. It waits for the explorer's handle to say the map is drawn (`VideoPageHandle`), as a
 * recording does.
 */
export class ThumbnailShooter {
  /** What it says as it goes. */
  private readonly report: ThumbnailOptions['report'];
  /** Starts the browser. */
  private readonly launch: () => Promise<Browser>;
  /** A city's network. */
  private readonly networkOf: (city: string) => City;
  /** A city's videos. */
  private readonly videosOf: (city: string) => CityVideos;

  public constructor(options: ThumbnailOptions) {
    this.report = options.report;
    this.launch = options.launch ?? (() => chromium.launch({ channel: 'chrome' }));
    this.networkOf = options.networkOf ?? (city => readCity(storedCity(city)));
    this.videosOf = options.videosOf ?? (city => readVideos(storedCity(city)));
  }

  /**
   * Takes the picture and writes it.
   *
   * @param thumbnail - The city, the video, the app and the file.
   * @throws {Error} For no such city or video, no app at the origin, or a page that never draws; Chrome is closed either way.
   */
  public async shoot(thumbnail: Thumbnail): Promise<void> {
    const video = thumbnailVideoOf(this.videosOf(thumbnail.city), thumbnail.video);
    const { facts, extent } = thumbnailNetworkOf(this.networkOf(thumbnail.city), video?.plan ?? null);
    const framing = framingOf(extent, THUMBNAIL_PAGE, NETWORK_AREA);
    const words = thumbnail.words ? wordsLayerOf(wordsOf(facts, video), THUMBNAIL_PAGE) : null;
    await assertServed(thumbnail.origin);
    const browser = await this.launch();
    try {
      const context = await browser.newContext({ viewport: THUMBNAIL_PAGE, deviceScaleFactor: THUMBNAIL_SCALE, colorScheme: 'dark', reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(THUMBNAIL_TIMEOUT_MS);
      page.on('pageerror', error => this.report(`thumbnail page: ${error.message}`));
      // The basemap's style is asked for by the page itself: it is answered bare.
      await page.route(STYLE_ADDRESS, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, json: bareStyleOf((await response.json()) as BasemapStyle) });
      });
      await page.goto(thumbnailAddressOf(thumbnail, facts.plan, framing), { waitUntil: 'networkidle' });
      await page.addStyleTag({ content: THUMBNAIL_CSS });
      await page.waitForFunction(() => {
        const handle = (window as RecordedWindow).raillineageVideo;
        return handle !== undefined && handle.state() !== 'loading' && handle.drawn();
      });
      if (words !== null) await this.write(page, words);
      await sleep(THUMBNAIL_SETTLE_MS);
      mkdirSync(dirname(thumbnail.out), { recursive: true });
      await page.screenshot({ path: thumbnail.out, type: 'jpeg', quality: THUMBNAIL_QUALITY });
      this.report(`${thumbnail.out}: ${THUMBNAIL_PAGE.width * THUMBNAIL_SCALE} × ${THUMBNAIL_PAGE.height * THUMBNAIL_SCALE}`);
    } finally {
      await browser.close();
    }
  }

  /**
   * Lays the words over the map, and waits for their typeface, so none is taken in another.
   *
   * @param page - The page.
   * @param layer - The words' layer, as HTML.
   */
  private async write(page: Page, layer: string): Promise<void> {
    await page.addStyleTag({ url: WORDS_FONT_STYLESHEET });
    await page.evaluate(async html => {
      document.body.insertAdjacentHTML('beforeend', html);
      await Promise.all([document.fonts.load('800 100px Outfit'), document.fonts.load('600 100px Outfit')]);
    }, layer);
  }
}
