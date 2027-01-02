import { readVideos, storedCity } from '@raillineage/parser/stored.utils';
import type { CityVideos } from '@raillineage/parser/video.types';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { STILL_FPS } from '../chrome/chrome.constants.ts';
import { StudioChrome } from '../chrome/chrome.service.ts';
import type { ChromeLauncher } from '../chrome/chrome.types.ts';
import { assertServed } from '../chrome/chrome.utils.ts';
import { THUMBNAIL_QUALITY, THUMBNAIL_VIEWPORT } from './thumbnail.constants.ts';
import type { Thumbnail, ThumbnailOptions } from './thumbnail.types.ts';
import { thumbnailAddressOf, thumbnailVideoOf } from './thumbnail.utils.ts';

/**
 * Takes a video's thumbnail: its page in the studio (`/<city>/thumbnail`, `ThumbnailView`), the city's whole
 * network, today's or with the plan one of its videos ends on built, framed to the picture's right side, on a
 * bare basemap tinted navy, with its words over it, its video's project's or the city's own, and RailLineage's
 * mark, or the map alone, for a design of its own; drawn in the studio's Chrome (`StudioChrome`) at 4K and
 * taken once its page says it is drawn. It reads the city's videos first, to refuse one the city does not have,
 * and knows no more of the picture: what it shows is the page's.
 */
export class ThumbnailShooter {
  /** What it says as it goes. */
  private readonly report: ThumbnailOptions['report'];
  /** Starts the browser: the Chrome installed, unless a test gives a stand-in. */
  private readonly launch: ChromeLauncher | undefined;
  /** A city's videos. */
  private readonly videosOf: (city: string) => CityVideos;

  public constructor(options: ThumbnailOptions) {
    this.report = options.report;
    this.launch = options.launch;
    this.videosOf = options.videosOf ?? (city => readVideos(storedCity(city)));
  }

  /**
   * Takes the picture and writes it.
   *
   * @param thumbnail - The city, the video, the studio and the file.
   * @throws {Error} For no such city or video, no studio at the origin, or a page that never draws; Chrome is closed either way.
   */
  public async shoot(thumbnail: Thumbnail): Promise<void> {
    thumbnailVideoOf(this.videosOf(thumbnail.city), thumbnail.video);
    await assertServed(thumbnail.origin);
    const chrome = new StudioChrome({ pageError: message => this.report(`thumbnail page: ${message}`), launch: this.launch });
    try {
      // A fresh profile, thrown away: a recording may have the studio's own open.
      await chrome.open({ viewport: THUMBNAIL_VIEWPORT, profile: null });
      await chrome.load(thumbnailAddressOf(thumbnail), STILL_FPS);
      const picture = await chrome.frame('jpeg', THUMBNAIL_QUALITY);
      mkdirSync(dirname(thumbnail.out), { recursive: true });
      writeFileSync(thumbnail.out, picture);
      const { width, height, scale } = THUMBNAIL_VIEWPORT;
      this.report(`${thumbnail.out}: ${width * scale} × ${height * scale}`);
    } finally {
      await chrome.close();
    }
  }
}
