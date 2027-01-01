import type { LineSegment } from '@raillineage/engine/engine.types';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { INTERCHANGE_PAUSE_OFFSET, PAUSE_IMAGES } from '../../../src/layers/ids.constants';
import type { MapImage } from '../../../src/layers/image.types';
import { interchangePauseFeatures, pauseBadgeImage, pauseBarsImage, pillFeatures } from '../../../src/layers/pauses.utils';
import { playbackOf } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/** About 1 km of longitude on the tiny network's line. */
const ONE_KM = 0.0144;

/**
 * Red's track on the tiny network, A – B – C – D, by its west end's distance from A, km.
 *
 * @returns Its line segments.
 */
const redTrack = (): Map<number, LineSegment> => {
  const { index } = playbackOf(tinyNetwork());
  const red = index.lineSegments.filter(lineSegment => lineSegment.line === 'red' && lineSegment.section === null);
  return new Map(red.map(lineSegment => [Math.round(lineSegment.segment.coordinates[0]![0] / ONE_KM), lineSegment]));
};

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
    const red = { id: lineId('red'), color: '#e2231a' };
    const stretchOf = (lineSegments: LineSegment[], until = toTimestamp('1945-03-01')) => ({
      line: lineId('red'),
      lineSegments,
      since: toTimestamp('1940-01-01'),
      until,
    });
    const pillsOf = (lineSegments: LineSegment[], pausing = new Set<LineSegment>()) =>
      pillFeatures([stretchOf(lineSegments)], new Map([[lineId('red'), red]]), pausing, PLAIN_TEXT.closed);

    test("says once for a stretch that it is closed, and until when, in its line's colour with ink that reads on it", () => {
      const track = redTrack();
      expect(pillsOf([track.get(2)!, track.get(0)!, track.get(1)!]).map(feature => feature.properties)).toEqual([
        { color: '#e2231a', ink: '#ffffff', label: 'closed until 1945-03-01', line: 'red', stepping: false },
      ]);
    });

    test('gives its text no day for its return, while nobody has said when it is back', () => {
      const pills = pillFeatures([stretchOf([redTrack().get(0)!], Infinity)], new Map([[lineId('red'), red]]), new Set(), PLAIN_TEXT.closed);
      expect(pills.map(({ properties }) => properties.label)).toEqual(['closed until undated']);
    });

    test('writes its pill between two stations at its middle, so it covers none: on the segment its middle falls on', () => {
      const track = redTrack();
      const pillAt = (lineSegments: LineSegment[]) => pillsOf(lineSegments)[0]!.geometry.coordinates[0] / ONE_KM;
      expect(pillAt([track.get(0)!, track.get(1)!, track.get(2)!])).toBeCloseTo(1.5);
      expect([0.5, 1.5]).toContainEqual(expect.closeTo(pillAt([track.get(0)!, track.get(1)!]), 5));
    });

    test("writes one pill for a stretch in parts, on one of them, the step's when the step starts or ends its spell", () => {
      const track = redTrack();
      const pills = pillsOf([track.get(0)!, track.get(2)!], new Set([track.get(0)!]));
      expect(pills.map(({ properties }) => properties.stepping)).toEqual([true]);
      expect([0.5, 2.5]).toContainEqual(expect.closeTo(pills[0]!.geometry.coordinates[0] / ONE_KM, 5));
    });
  });

  describe('interchangePauseFeatures', () => {
    const red = { id: lineId('red'), color: '#e2231a' };
    const awayAtB = new Map([[stationId('b'), [{ line: lineId('red'), until: toTimestamp('1945-03-01') }]]]);
    const besideB = (track: Map<number, LineSegment>, paused: Set<LineSegment>, pausing: Set<LineSegment>, away = awayAtB) =>
      interchangePauseFeatures(
        away,
        station => [...track.values()].filter(({ segment }) => segment.stationA === station || segment.stationB === station),
        new Map([[lineId('red'), red]]),
        paused,
        pausing,
      );

    test("sets a line's badge beside the station, towards its paused track, whichever end of it the station is", () => {
      const track = redTrack();
      const east = besideB(track, new Set([track.get(1)!]), new Set());
      expect(east.map(({ geometry, properties }) => [geometry.coordinates[0] / ONE_KM, properties])).toEqual([
        [
          expect.closeTo(1),
          { color: '#e2231a', ink: '#ffffff', line: 'red', stepping: false, offset: [expect.closeTo(INTERCHANGE_PAUSE_OFFSET), expect.closeTo(0)] },
        ],
      ]);
      const west = besideB(track, new Set([track.get(0)!]), new Set());
      expect(west[0]!.properties.offset).toEqual([expect.closeTo(-INTERCHANGE_PAUSE_OFFSET), expect.closeTo(0)]);
    });

    test("is the step's when it starts or ends its line's spell there, and none for a line with no track at the station", () => {
      const track = redTrack();
      expect(besideB(track, new Set([track.get(1)!]), new Set([track.get(1)!])).map(({ properties }) => properties.stepping)).toEqual([true]);
      expect(besideB(track, new Set(), new Set(), new Map([[stationId('b'), [{ line: lineId('blue'), until: toTimestamp('1945-03-01') }]]]))).toEqual([]);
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
