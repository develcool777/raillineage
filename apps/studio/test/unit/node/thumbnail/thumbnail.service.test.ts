import { planId } from '@raillineage/parser/testing/ids';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { chromeWith, FRAME } from '@test/support/chrome.utils';
import { videoEndingOn, videosOf } from '@test/support/videos.utils';
import type { ChromeLauncher } from '~/node/chrome/chrome.types';
import { THUMBNAIL_QUALITY, THUMBNAIL_VIEWPORT } from '~/node/thumbnail/thumbnail.constants';
import { ThumbnailShooter } from '~/node/thumbnail/thumbnail.service';
import type { Thumbnail } from '~/node/thumbnail/thumbnail.types';

/** The test city's one video, which ends on its network's first plan. */
const VIDEO = videoEndingOn(planId('first'));

/**
 * A thumbnail of the test city's video, from the studio, written two folders down in a folder of its own, neither
 * made yet, removed after the test.
 *
 * @param words - Whether its words are laid over the map: they are unless told.
 * @returns The thumbnail.
 */
const thumbnailInFolder = (words = true): Thumbnail => {
  const folder = mkdtempSync(join(tmpdir(), 'raillineage-thumbnail-'));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return { city: 'test', video: VIDEO.id, origin: 'http://localhost:5181', out: join(folder, 'videos', 'test', 'first.thumbnail.jpg'), words };
};

/**
 * A shooter with a stand-in Chrome, the test city's one video its videos, the studio served.
 *
 * @param launch - Starts the stand-in Chrome.
 * @returns The shooter, and what it said.
 */
const shooterWith = (launch: ChromeLauncher) => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response()));
  const said: string[] = [];
  return {
    shooter: new ThumbnailShooter({
      launch,
      report: line => {
        said.push(line);
      },
      videosOf: () => videosOf(VIDEO),
    }),
    said,
  };
};

describe('ThumbnailShooter', () => {
  test("takes the thumbnail's page in the studio at 4K, on a fresh profile, once it is ready, writes it, and closes Chrome", async () => {
    const { launch, seen } = chromeWith({ still: true });
    const { shooter, said } = shooterWith(launch);
    const thumbnail = thumbnailInFolder();
    await shooter.shoot(thumbnail);
    expect(seen.setups).toEqual([{ viewport: THUMBNAIL_VIEWPORT, profile: null }]);
    expect(seen.loads).toEqual(['http://localhost:5181/test/thumbnail?video=test-video']);
    expect(seen.shotOptions).toEqual([expect.objectContaining({ format: 'jpeg', quality: THUMBNAIL_QUALITY })]);
    expect(readFileSync(thumbnail.out)).toEqual(FRAME);
    expect(said).toEqual([`${thumbnail.out}: 3840 × 2160`]);
    expect(seen.closes).toBe(1);
  });

  test('asks its page for the map alone, with no words, and for the network today, with no video', async () => {
    const { launch, seen } = chromeWith({ still: true });
    const { shooter } = shooterWith(launch);
    await shooter.shoot(thumbnailInFolder(false));
    await shooter.shoot({ ...thumbnailInFolder(), video: null });
    expect(seen.loads).toEqual(['http://localhost:5181/test/thumbnail?video=test-video&words=0', 'http://localhost:5181/test/thumbnail']);
  });

  test('says what its page throws', async () => {
    const { launch, throwInPage } = chromeWith({ still: true, onFrame: () => throwInPage('WebGL2 is not supported') });
    const { shooter, said } = shooterWith(launch);
    await shooter.shoot(thumbnailInFolder());
    expect(said[0]).toBe('thumbnail page: WebGL2 is not supported');
  });

  test('says so for a video the city does not have, or no studio served, before starting Chrome', async () => {
    const { launch } = chromeWith({ still: true });
    const { shooter } = shooterWith(launch);
    await expect(shooter.shoot({ ...thumbnailInFolder(), video: 'test-2070' })).rejects.toThrow('no video test-2070 here: its videos are test-video');
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed')));
    await expect(shooter.shoot(thumbnailInFolder())).rejects.toThrow('nothing serves the studio at http://localhost:5181: start it');
    expect(launch).not.toHaveBeenCalled();
  });

  test('closes Chrome, and writes nothing, when the page fails', async () => {
    const { launch, seen } = chromeWith({ still: true, fails: new Error('net::ERR_CONNECTION_REFUSED') });
    const { shooter } = shooterWith(launch);
    const thumbnail = thumbnailInFolder();
    await expect(shooter.shoot(thumbnail)).rejects.toThrow('net::ERR_CONNECTION_REFUSED');
    expect(seen.closes).toBe(1);
    expect(existsSync(thumbnail.out)).toBe(false);
  });
});
