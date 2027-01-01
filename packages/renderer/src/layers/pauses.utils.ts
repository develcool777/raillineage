import type { SceneBadge, SceneClosure } from '@raillineage/engine/scene.types';
import { inkOn } from '@raillineage/utils/color.utils';
import type { MapText } from '../transitMap.types';
import { INTERCHANGE_PAUSE_OFFSET, PAUSE_IMAGES } from './ids.constants';
import type { MapImage } from './image.types';
import { outsideBox, SDF_RADIUS, sdfImage } from './sdf.utils';
import type { InterchangePauseProperties, PauseProperties, PointFeature } from './snapshot.types';
import type { LineColors } from './style.types';

/** Half a bar of the pause mark (‖), and how far each stands from its middle, in the image's pixels. */
const BAR = { halfWidth: 2.5, halfHeight: 7, radius: 1, apart: 4.5 } as const;

/**
 * How far a point is outside one bar of the pause mark, pixels: negative inside it.
 *
 * @param x - Across, from the bar's middle.
 * @param y - Down, from the bar's middle.
 * @returns The signed distance.
 */
const outsideBar = (x: number, y: number): number => outsideBox(x, y, BAR.halfWidth, BAR.halfHeight, BAR.radius);

/**
 * A line's pause badge beside a station, as MapLibre takes it: a disc, as a signed distance field, so a
 * layer colours it in its line's colour.
 *
 * @returns The image.
 */
export const pauseBadgeImage = (): MapImage => {
  const { size, pixelRatio } = PAUSE_IMAGES;
  return sdfImage(size, (x, y) => Math.hypot(x, y) - (size / 2 - SDF_RADIUS), { pixelRatio });
};

/**
 * A spell's two bars (‖), as MapLibre takes them: drawn on a line's badge beside a station and on its
 * stations out of service, as a signed distance field, so a layer colours them.
 *
 * @returns The image.
 */
export const pauseBarsImage = (): MapImage =>
  sdfImage(PAUSE_IMAGES.size, (x, y) => Math.min(outsideBar(x - BAR.apart, y), outsideBar(x + BAR.apart, y)), { pixelRatio: PAUSE_IMAGES.pixelRatio });

/**
 * The pill of each stretch closed for a spell, saying it is closed and until when, where the scene
 * puts it: said once for the stretch, not along it, nor under each of its stations' names.
 *
 * @param closures - The stretches.
 * @param colorOf - Each line's colour this frame.
 * @param closed - What a pill says, the app's words (`MapText.closed`).
 * @returns The pills.
 */
export const pillFeatures = (closures: readonly SceneClosure[], colorOf: LineColors, closed: MapText['closed']): PointFeature<PauseProperties>[] =>
  closures.map(({ line, until, at, stepping }) => {
    const color = colorOf(line);
    return {
      type: 'Feature',
      properties: { color, ink: inkOn(color), label: closed(until), line: line.id, stepping },
      geometry: { type: 'Point', coordinates: at },
    };
  });

/**
 * The pause badges (‖) of the lines away from stations the rest of whose lines call: one a line, beside
 * the station's ring on the side its track leaves it, as the scene says, so the badge says which.
 *
 * @param badges - The badges.
 * @param colorOf - Each line's colour this frame.
 * @returns The badges.
 */
export const interchangePauseFeatures = (badges: readonly SceneBadge[], colorOf: LineColors): PointFeature<InterchangePauseProperties>[] =>
  badges.map(({ line, at, way, stepping }) => {
    const color = colorOf(line);
    return {
      type: 'Feature',
      properties: {
        color,
        ink: inkOn(color),
        line: line.id,
        stepping,
        // The way on the ground, east and north, on screen: east, and down for south.
        offset: [way[0] * INTERCHANGE_PAUSE_OFFSET, -way[1] * INTERCHANGE_PAUSE_OFFSET],
      },
      geometry: { type: 'Point', coordinates: at },
    };
  });
