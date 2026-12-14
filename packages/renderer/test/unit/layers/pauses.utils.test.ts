import { toTimestamp } from '@raillineage/core/date.utils';
import type { LineSegment } from '@raillineage/network/engine.types';
import { tinyNetwork } from '@raillineage/network/testing/tinyNetwork';
import { lineId, stationId } from '@raillineage/schema/testing/ids';
import { describe, expect, test } from 'vitest';
import { INTERCHANGE_PAUSE_OFFSET, PAUSE_IMAGES } from '../../../src/layers/ids.constants';
import type { MapImage } from '../../../src/layers/image.types';
import { interchangePauseFeatures, pauseBadgeImage, pauseBarsImage, pauseFeatures } from '../../../src/layers/pauses.utils';
import { playbackOf } from '../../support/playback.utils';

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
  describe('pauseFeatures', () => {
    const red = { id: lineId('red'), color: '#e2231a' };
    const stretchOf = (lineSegments: LineSegment[]) => ({
      line: lineId('red'),
      lineSegments,
      since: toTimestamp('1940-01-01'),
      until: toTimestamp('1945-03-01'),
    });
    const kmOf = (points: number[][]) => points.map(([longitude]) => Math.round(longitude! / ONE_KM));

    test("marks a stretch along its track from an end, however its segments are listed, and says when it is back, in its line's colour with ink that reads on it", () => {
      const track = redTrack();
      const { badges, pills } = pauseFeatures([stretchOf([track.get(2)!, track.get(0)!, track.get(1)!])], new Map([[lineId('red'), red]]), new Set());
      expect(badges.map(({ geometry }) => kmOf(geometry.coordinates))).toSatisfy(
        (lines: number[][]) => lines.length === 1 && [[0, 1, 2, 3].join(','), [3, 2, 1, 0].join(',')].includes(lines[0]!.join(',')),
      );
      expect([...badges, ...pills].map(feature => feature.properties)).toEqual(
        [0, 1].map(() => ({ color: '#e2231a', ink: '#ffffff', label: 'until March 1945', line: 'red', stepping: false })),
      );
    });

    test('writes its pill between two stations at its middle, so it covers none: on the segment its middle falls on', () => {
      const track = redTrack();
      const pillAt = (lineSegments: LineSegment[]) =>
        pauseFeatures([stretchOf(lineSegments)], new Map([[lineId('red'), red]]), new Set()).pills[0]!.geometry.coordinates[0] / ONE_KM;
      expect(pillAt([track.get(0)!, track.get(1)!, track.get(2)!])).toBeCloseTo(1.5);
      expect([0.5, 1.5]).toContainEqual(expect.closeTo(pillAt([track.get(0)!, track.get(1)!]), 5));
    });

    test("marks each part of a stretch that is not one line, its pill on the longest, and its marks the step's when it starts or ends their spell", () => {
      const track = redTrack();
      const { badges, pills } = pauseFeatures([stretchOf([track.get(0)!, track.get(2)!])], new Map([[lineId('red'), red]]), new Set([track.get(0)!]));
      expect(badges.map(({ geometry }) => kmOf(geometry.coordinates).toSorted((first, second) => first - second))).toEqual([
        [0, 1],
        [2, 3],
      ]);
      expect([pills.length, pills[0]!.properties.stepping]).toEqual([1, true]);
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
