import { readCity, storedCity } from '@raillineage/parser/stored.utils';
import { boundsOf } from '@raillineage/utils/geometry.utils';
import { describe, expect, test } from 'vitest';
import { PICTURE_MAX_ZOOM, PICTURE_PADDING } from '~/features/pictures/pictures.constants';
import { pictureOf } from '~/features/pictures/pictures.utils';

/**
 * A city kept, by its id, as the parser reads it.
 *
 * @param id - The city's folder.
 * @returns The city.
 */
const keptCity = (id: string) => readCity(storedCity(id));

describe('PicturesUtils', () => {
  describe('pictureOf', () => {
    test("draws today's track in each picture's theme and its colours, the network's first line on top", () => {
      const london = keptCity('london');
      const first = Object.values(london.lines)[0];
      const dark = pictureOf(london, 'dark');
      expect(dark?.theme).toBe('dark');
      expect(dark?.track.length).toBeGreaterThan(10);
      expect(dark?.track.every(line => line.dashed === false)).toBe(true);
      expect(dark?.track.at(-1)?.color).toBe(first?.darkColor);
      expect(pictureOf(london, 'light')).toMatchObject({ theme: 'light', track: expect.arrayContaining([expect.objectContaining({ color: first?.color })]) });
      expect(pictureOf(london, 'social')).toEqual(dark);
    });

    test('draws a network never built as its first plan, dashed', () => {
      const track = pictureOf(keptCity('bratislava'), 'light')?.track ?? [];
      expect(track.length).toBeGreaterThan(0);
      expect(track.every(line => line.dashed)).toBe(true);
    });

    test('frames the box round the track it draws, inside the room kept round it, no closer than one short line wants', () => {
      const picture = pictureOf(keptCity('kyiv'), 'dark');
      expect(picture).toMatchObject({ padding: PICTURE_PADDING, maxZoom: PICTURE_MAX_ZOOM });
      expect(picture?.bounds).toEqual(boundsOf(picture?.track.flatMap(line => line.paths.flat()) ?? []));
    });

    test('has nothing to draw of a network with no track', () => {
      const kyiv = keptCity('kyiv');
      expect(pictureOf({ ...kyiv, segments: [], plans: {} }, 'dark')).toBeNull();
    });
  });
});
