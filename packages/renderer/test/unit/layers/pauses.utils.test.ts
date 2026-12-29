import type { LineIdentity } from '@raillineage/engine/scene.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { LineId } from '@raillineage/parser/network.types';
import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { describe, expect, test } from 'vitest';
import { INTERCHANGE_PAUSE_OFFSET, PAUSE_IMAGES } from '../../../src/layers/ids.constants';
import type { MapImage } from '../../../src/layers/image.types';
import { interchangePauseFeatures, pauseBadgeImage, pauseBarsImage, pillFeatures } from '../../../src/layers/pauses.utils';
import type { RenderState } from '../../../src/layers/style.types';
import { colorsAsDrawn } from '../../../src/layers/style.utils';
import { playbackOf, renderStateOf } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/** The lines' colours in the theme the tests draw in. */
const COLOURS: Partial<Record<LineId, string>> = { [lineId('red')]: '#e2231a', [lineId('pink')]: '#ffaacc' };

/** The tiny network at its start, its lines in the test theme's colours. */
const STATE: RenderState = { ...renderStateOf(playbackOf(asCity(tinyNetwork()))), baseColor: line => COLOURS[line] ?? '#000000' };

/** Where the scene puts what a test draws: between B and C. */
const MIDWAY: LngLat = [0.0216, 51.5];

/** Red, as the scene names it. */
const RED: LineIdentity = { id: lineId('red') };

/** Pink becoming its own line, drawn as red until then. */
const PINK: LineIdentity = { id: lineId('pink'), previousId: lineId('red') };

/**
 * An image's alpha at a pixel, as MapLibre reads an SDF: above 0.75 inside the shape, below it outside.
 *
 * @param image - The image.
 * @param column - Across.
 * @param row - Down.
 * @returns The alpha, 0 to 1.
 */
const alphaAt = ({ image }: MapImage, column: number, row: number): number => (image.data[(row * image.width + column) * 4 + 3] ?? 0) / 255;

describe('PausesUtils', () => {
  describe('pillFeatures', () => {
    test("says once for a stretch that it is closed, and until when, where the scene puts it, in its line's colour with ink that reads on it", () => {
      const pills = pillFeatures([{ line: RED, until: toTimestamp('1945-03-01'), at: MIDWAY, stepping: false }], colorsAsDrawn(STATE), PLAIN_TEXT.closed);
      expect(pills.map(({ geometry, properties }) => [geometry.coordinates, properties])).toEqual([
        [MIDWAY, { color: '#e2231a', ink: '#ffffff', label: 'closed until 1945-03-01', line: 'red', stepping: false }],
      ]);
    });

    test('gives its text no day for its return, while nobody has said when it is back', () => {
      const pills = pillFeatures([{ line: RED, until: Infinity, at: MIDWAY, stepping: false }], colorsAsDrawn(STATE), PLAIN_TEXT.closed);
      expect(pills.map(({ properties }) => properties.label)).toEqual(['closed until undated']);
    });

    test("is the change's as it starts or ends its spell, in its line's colour as far as it has blended", () => {
      const [pill] = pillFeatures(
        [{ line: PINK, until: Infinity, at: MIDWAY, stepping: true }],
        colorsAsDrawn({ ...STATE, base: { stepping: true, blend: 0.5 } }),
        PLAIN_TEXT.closed,
      );
      expect([pill?.properties.stepping, pill?.properties.line, pill?.properties.color]).toEqual([true, 'pink', '#f16773']);
    });
  });

  describe('interchangePauseFeatures', () => {
    /**
     * A badge of red's at B, its track leaving the way given.
     *
     * @param way - The way on the ground: east, north.
     * @param stepping - The change playing starts or ends red's spell there.
     * @returns The badge's feature.
     */
    const badgeLeaving = (way: [number, number], stepping = false) =>
      interchangePauseFeatures([{ station: stationId('b'), line: RED, at: MIDWAY, way, stepping }], colorsAsDrawn(STATE))[0]!;

    test("sets a line's badge at its station, in its line's colour with ink that reads on it, off towards where its track leaves", () => {
      expect([badgeLeaving([1, 0]).geometry.coordinates, badgeLeaving([1, 0]).properties]).toEqual([
        MIDWAY,
        { color: '#e2231a', ink: '#ffffff', line: 'red', stepping: false, offset: [expect.closeTo(INTERCHANGE_PAUSE_OFFSET), expect.closeTo(0)] },
      ]);
      expect(badgeLeaving([-1, 0]).properties.offset).toEqual([expect.closeTo(-INTERCHANGE_PAUSE_OFFSET), expect.closeTo(0)]);
    });

    test('turns the way on the ground into one on screen: north is up the screen, south down it', () => {
      expect(badgeLeaving([0, 1]).properties.offset).toEqual([expect.closeTo(0), expect.closeTo(-INTERCHANGE_PAUSE_OFFSET)]);
      expect(badgeLeaving([0, -1]).properties.offset).toEqual([expect.closeTo(0), expect.closeTo(INTERCHANGE_PAUSE_OFFSET)]);
    });

    test("is the change's as it starts or ends its line's spell there, in its line's colour as far as it has blended", () => {
      const [badge] = interchangePauseFeatures(
        [{ station: stationId('b'), line: PINK, at: MIDWAY, way: [1, 0], stepping: true }],
        colorsAsDrawn({ ...STATE, base: { stepping: true, blend: 0.5 } }),
      );
      expect([badgeLeaving([1, 0], true).properties.stepping, badge?.properties.line, badge?.properties.color]).toEqual([true, 'pink', '#f16773']);
    });
  });

  describe('the images', () => {
    const { size } = PAUSE_IMAGES;
    const middle = size / 2;

    test('the badge is a disc: inside at its middle, outside at its corners', () => {
      const badge = pauseBadgeImage();
      expect([badge.options.sdf, badge.options.pixelRatio, alphaAt(badge, middle, middle), alphaAt(badge, 6, 6)]).toEqual([
        true,
        PAUSE_IMAGES.pixelRatio,
        1,
        0,
      ]);
    });

    test('the bars are two, standing apart: outside between them, inside each', () => {
      const bars = pauseBarsImage();
      expect(alphaAt(bars, middle, middle)).toBeLessThan(0.75);
      expect([alphaAt(bars, middle - 5, middle), alphaAt(bars, middle + 4, middle)].every(alpha => alpha > 0.75)).toBe(true);
      expect(alphaAt(bars, middle - 5, middle - 12)).toBeLessThan(0.75);
    });
  });
});
