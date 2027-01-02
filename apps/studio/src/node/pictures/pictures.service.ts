import { CITY_PICTURES, PICTURE_SCALE } from '@raillineage/parser/files.constants';
import { writePicture } from '@raillineage/parser/stored.utils';
import { keysOf } from '@raillineage/utils/collection.utils';
import { STILL_FPS } from '../chrome/chrome.constants.ts';
import { StudioChrome } from '../chrome/chrome.service.ts';
import type { ChromeLauncher } from '../chrome/chrome.types.ts';
import { assertServed } from '../chrome/chrome.utils.ts';
import { PICTURE_QUALITY } from './pictures.constants.ts';
import type { PictureOptions, PicturesAsked } from './pictures.types.ts';
import { picturePagePathOf } from './pictures.utils.ts';

/**
 * Draws cities' pictures, the landing's, dark and light, and the social card, and writes each beside its city's
 * network through the parser (`writePicture`): each a page of the studio's (`/<city>/picture/<picture>`,
 * `PictureView`), drawn in the studio's Chrome (`StudioChrome`), on a fresh profile, in a window of the picture's
 * size at the scale pictures are drawn at (`CITY_PICTURES`, `PICTURE_SCALE`), and taken in its file's format once its
 * page says it is drawn. It knows no more of a picture: what it shows is the page's.
 */
export class PictureTaker {
  /** What it says as it goes. */
  private readonly report: PictureOptions['report'];
  /** Starts the browser: the Chrome installed, unless a test gives a stand-in. */
  private readonly launch: ChromeLauncher | undefined;

  public constructor(options: PictureOptions) {
    this.report = options.report;
    this.launch = options.launch;
  }

  /**
   * Draws the pictures asked for and writes them, a Chrome for each kind of picture, its window its size.
   *
   * @param asked - The cities, and where the studio is served.
   * @throws {Error} For no studio at the origin, or a page that never draws; Chrome is closed either way.
   */
  public async draw(asked: PicturesAsked): Promise<void> {
    await assertServed(asked.origin);
    for (const picture of keysOf(CITY_PICTURES)) {
      const { size, format } = CITY_PICTURES[picture];
      const chrome = new StudioChrome({ pageError: message => this.report(`picture page: ${message}`), launch: this.launch });
      try {
        // A fresh profile, thrown away: a recording may have the studio's own open.
        await chrome.open({ viewport: { ...size, scale: PICTURE_SCALE }, profile: null });
        for (const city of asked.cities) {
          await chrome.load(new URL(picturePagePathOf(city.id, picture), asked.origin).href, STILL_FPS);
          const bytes = await chrome.frame(format, PICTURE_QUALITY);
          writePicture(city, picture, bytes);
          this.report(`${city.id} ${picture}: ${Math.round(bytes.length / 1024)} KB`);
        }
      } finally {
        await chrome.close();
      }
    }
  }
}
