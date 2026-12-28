import { LANDING_PICTURE_SIZE, LANDING_PICTURES } from '@raillineage/parser/files.constants';
import { fileOf } from '@raillineage/parser/files.utils';
import { readNetwork, storedCities, storedCity } from '@raillineage/parser/stored.utils';
import { boundsOf } from '@raillineage/utils/geometry.utils';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { MAX_PREVIEW_ZOOM, PREVIEW_PADDING } from '../../../../src/data/preview/preview.constants.ts';
import { previewRequestOf } from '../../../../src/data/preview/preview.utils.ts';

/**
 * A city's network, by its id.
 *
 * @param id - The city's folder.
 * @returns Its network.
 */
const networkOf = (id: string) => readNetwork(storedCity(id));

/**
 * The track a preview of a city draws, in a theme.
 *
 * @param id - The city's folder.
 * @param theme - The preview's theme.
 * @returns The track by line, bottom first.
 */
const trackOf = (id: string, theme: 'light' | 'dark') => previewRequestOf(networkOf(id), theme, LANDING_PICTURE_SIZE)?.track ?? [];

describe('PreviewUtils', () => {
  describe('previewRequestOf', () => {
    test("draws today's track in each theme's colours, the first line on top", () => {
      const london = networkOf('london');
      const dark = trackOf('london', 'dark');
      expect(dark.length).toBeGreaterThan(10);
      expect(dark.every(line => !line.dashed)).toBe(true);
      // The network's first line is drawn last, on top.
      const first = Object.values(london.lines)[0];
      expect(dark.at(-1)?.color).toBe(first?.darkColor ?? first?.color);
    });

    test('draws a network never built as its first plan, dashed', () => {
      const track = trackOf('bratislava', 'light');
      expect(track.length).toBeGreaterThan(0);
      expect(track.every(line => line.dashed)).toBe(true);
    });

    test('frames the box round the track it draws, at the preview size', () => {
      const request = previewRequestOf(networkOf('kyiv'), 'dark', LANDING_PICTURE_SIZE);
      expect(request).toMatchObject({ ...LANDING_PICTURE_SIZE, padding: PREVIEW_PADDING, maxZoom: MAX_PREVIEW_ZOOM });
      expect(request?.bounds).toEqual(boundsOf(request?.track?.flatMap(line => line.paths.flat()) ?? []));
    });

    test('asks for no picture of a network with no track', () => {
      const kyiv = networkOf('kyiv');
      expect(previewRequestOf({ ...kyiv, lines: {}, stations: {}, segments: [], plans: {} }, 'dark', LANDING_PICTURE_SIZE)).toBeNull();
    });
  });

  describe('every city', () => {
    test.each(storedCities())('$id has its pictures drawn, a preview in every theme and its social card (pnpm data:previews <city>)', city => {
      for (const picture of [...LANDING_PICTURES, 'social' as const]) {
        const file = fileOf(city, picture);
        expect(statSync(join(city.root, file), { throwIfNoEntry: false })?.size ?? 0, file).toBeGreaterThan(2048);
      }
    });
  });
});
