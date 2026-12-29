import { RADIANS_PER_DEGREE } from '@raillineage/utils/geometry.constants';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { latitudeOf, mercatorY } from '@raillineage/utils/geometry.utils';
import type { MapView, Padding } from '../transitMap.types';
import { MAP_TILE_PX, MAX_MAP_ZOOM } from './camera.constants';
import type { CameraFrame, CameraPose } from './camera.types';

/**
 * Where a point is in MapLibre's world: Web Mercator, the whole world 0..1 across and down.
 *
 * @param point - The point.
 * @returns Its x and y.
 */
export const mercatorOf = ([longitude, latitude]: LngLat): [number, number] => [(longitude + 180) / 360, 0.5 - mercatorY(latitude) / (2 * Math.PI)];

/**
 * The point at a place in MapLibre's world: `mercatorOf` undone.
 *
 * @param place - Its x and y, the whole world 0..1.
 * @returns The point.
 */
export const lngLatAt = ([x, y]: readonly [number, number]): LngLat => [x * 360 - 180, latitudeOf((0.5 - y) * 2 * Math.PI)];

/**
 * How many pixels the whole world is across at a zoom: the map's pixels there, Mercator units' worth one each.
 *
 * @param zoom - The zoom.
 * @returns Pixels.
 */
export const worldPixelsAt = (zoom: number): number => MAP_TILE_PX * 2 ** zoom;

/**
 * An offset on the screen or in the world turned about its origin, clockwise as the screen shows it.
 *
 * @param offset - Its x and y, down the screen positive.
 * @param degrees - How far to turn it.
 * @returns It turned.
 */
const turned = ([x, y]: readonly [number, number], degrees: number): [number, number] => {
  const radians = degrees * RADIANS_PER_DEGREE;
  return [x * Math.cos(radians) - y * Math.sin(radians), x * Math.sin(radians) + y * Math.cos(radians)];
};

/**
 * Where a point is drawn in a frame, the camera at a pose: flat, its tilt left out, as MapLibre's own fit
 * leaves it; the camera's centre drawn in the middle of what the panels over the frame leave.
 *
 * @param point - The point.
 * @param pose - Where the camera is.
 * @param frame - Its size, and the panels over it.
 * @returns Its x and y on the frame, pixels.
 */
export const screenOf = (point: LngLat, pose: CameraPose, frame: CameraFrame): [number, number] => {
  const [x, y] = mercatorOf(point);
  const [centerX, centerY] = mercatorOf(pose.center);
  const scale = worldPixelsAt(pose.zoom);
  const [right, down] = turned([(x - centerX) * scale, (y - centerY) * scale], -pose.bearing);
  const { cover, width, height } = frame;
  return [cover.left + (width - cover.left - cover.right) / 2 + right, cover.top + (height - cover.top - cover.bottom) / 2 + down];
};

/**
 * How far apart two points are drawn at a zoom, flat, pixels.
 *
 * @param from - One point.
 * @param to - The other.
 * @param zoom - The zoom.
 * @returns The pixels between them.
 */
export const pixelsBetween = (from: LngLat, to: LngLat, zoom: number): number => {
  const [fromX, fromY] = mercatorOf(from);
  const [toX, toY] = mercatorOf(to);
  return Math.hypot(toX - fromX, toY - fromY) * worldPixelsAt(zoom);
};

/**
 * The camera that frames a box in a frame, facing a way: as close as puts the box inside what the panels
 * over the frame and the padding leave, up to `maxZoom`, the box in the middle of that room. MapLibre's
 * own fit (`cameraForBounds`), worked out without a map: the box turned by the bearing, its tilt left
 * out, as MapLibre's leaves it.
 *
 * @param bounds - The box.
 * @param frame - The frame's size, and the panels over it.
 * @param padding - Room kept clear inside what the panels leave.
 * @param maxZoom - The closest the camera may go.
 * @param bearing - The way the camera faces, degrees clockwise from north.
 * @returns Where it looks and how close; `null` where the padding leaves no room to frame in.
 */
export const fitOf = (bounds: Bounds, frame: CameraFrame, padding: Padding, maxZoom: number, bearing: number): MapView | null => {
  const [[west, south], [east, north]] = bounds;
  const [westX, northY] = mercatorOf([west, north]);
  const [eastX, southY] = mercatorOf([east, south]);
  const corners = [
    [westX, northY],
    [eastX, northY],
    [eastX, southY],
    [westX, southY],
  ].map(corner => turned(corner as [number, number], -bearing));
  const across = Math.max(...corners.map(([x]) => x)) - Math.min(...corners.map(([x]) => x));
  const down = Math.max(...corners.map(([, y]) => y)) - Math.min(...corners.map(([, y]) => y));
  const { cover } = frame;
  const width = frame.width - cover.left - cover.right - padding.left - padding.right;
  const height = frame.height - cover.top - cover.bottom - padding.top - padding.bottom;
  if (width <= 0 || height <= 0) return null;
  const zoom = Math.min(Math.log2(Math.min(width / across, height / down) / MAP_TILE_PX), maxZoom, MAX_MAP_ZOOM);
  // The room's middle is off the frame's by half what the padding takes more on one side, turned into the world.
  const [offsetX, offsetY] = turned([(padding.left - padding.right) / 2, (padding.top - padding.bottom) / 2], bearing);
  const scale = worldPixelsAt(zoom);
  return { center: lngLatAt([(westX + eastX) / 2 - offsetX / scale, (northY + southY) / 2 - offsetY / scale]), zoom };
};
