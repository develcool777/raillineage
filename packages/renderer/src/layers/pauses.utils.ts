import { pushTo } from '@raillineage/core/collection.utils';
import { inkOn } from '@raillineage/core/color.utils';
import type { LngLat } from '@raillineage/core/geometry.types';
import { offsetKm, sliceAlong } from '@raillineage/core/geometry.utils';
import { required } from '@raillineage/core/required.utils';
import { backSaid } from '@raillineage/network/caption.utils';
import type { AwayLine, LineSegment, SpellStretch, TrackSegment } from '@raillineage/network/engine.types';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import { INTERCHANGE_PAUSE_OFFSET, PAUSE_IMAGES } from './ids.constants';
import type { MapImage } from './image.types';
import { outsideBox, SDF_RADIUS, sdfImage } from './sdf.utils';
import type { InterchangePauseProperties, PauseFeature, PauseProperties, PointFeature } from './snapshot.types';
import type { ResolvedLine } from './style.types';

/** How far along a line's track from a station the way it leaves is taken, km: past a kink at the platform. */
const LEAVING_KM = 0.15;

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
 * A spell's badge along its track, as MapLibre takes it: a disc, as a signed distance field, so a
 * layer colours it in its line's colour.
 *
 * @returns The image.
 */
export const pauseBadgeImage = (): MapImage => {
  const { size, pixelRatio } = PAUSE_IMAGES;
  return sdfImage(size, (x, y) => Math.hypot(x, y) - (size / 2 - SDF_RADIUS), { pixelRatio });
};

/**
 * A spell's two bars (‖), as MapLibre takes them: drawn on its badges and on its stations out of
 * service, as a signed distance field, so a layer colours them.
 *
 * @returns The image.
 */
export const pauseBarsImage = (): MapImage =>
  sdfImage(PAUSE_IMAGES.size, (x, y) => Math.min(outsideBar(x - BAR.apart, y), outsideBar(x + BAR.apart, y)), { pixelRatio: PAUSE_IMAGES.pixelRatio });

/** A walk along a stretch: its segments in turn, each the way it is walked. */
type Walk = { segment: TrackSegment; forwards: boolean }[];

/**
 * Walks a stretch's track from a station, station to station, while a segment is left there: the
 * segments taken from those left.
 *
 * @param from - The station it starts at.
 * @param freeAt - The segments left at a station.
 * @param remaining - The segments left; those walked are taken from it.
 * @returns The walk.
 */
const walkFrom = (from: StationId, freeAt: (station: StationId) => TrackSegment[], remaining: Set<TrackSegment>): Walk => {
  const walk: Walk = [];
  let station = from;
  for (let segment = freeAt(station)[0]; segment; segment = freeAt(station)[0]) {
    remaining.delete(segment);
    const forwards = segment.stationA === station;
    walk.push({ segment, forwards });
    station = forwards ? segment.stationB : segment.stationA;
  }
  return walk;
};

/**
 * A stretch's track as walks to place marks along: each from an end, station to station; a branch, or
 * what a loop leaves, a walk of its own.
 *
 * @param lineSegments - The stretch's line segments.
 * @returns The walks.
 */
const walksOf = (lineSegments: readonly LineSegment[]): Walk[] => {
  const remaining = new Set(lineSegments.map(lineSegment => lineSegment.segment));
  const segmentsAt = new Map<StationId, TrackSegment[]>();
  for (const segment of remaining) for (const station of [segment.stationA, segment.stationB]) pushTo(segmentsAt, station, segment);
  const freeAt = (station: StationId) => (segmentsAt.get(station) ?? []).filter(segment => remaining.has(segment));
  const isEnd = (station: StationId) => freeAt(station).length === 1;
  const walks: Walk[] = [];
  while (remaining.size > 0) {
    const first = [...remaining].find(segment => isEnd(segment.stationA) || isEnd(segment.stationB)) ?? required([...remaining][0], 'a segment left');
    walks.push(walkFrom(isEnd(first.stationB) && !isEnd(first.stationA) ? first.stationB : first.stationA, freeAt, remaining));
  }
  return walks;
};

/**
 * A walk's points, each join once.
 *
 * @param walk - The walk.
 * @returns Its points.
 */
const pointsOf = (walk: Walk): LngLat[] =>
  walk.flatMap(({ segment, forwards }, step) => (forwards ? segment.coordinates : segment.reversedCoordinates).slice(step > 0 ? 1 : 0));

/**
 * Where a walk's pill goes: half way along the segment its middle falls on, between two stations, so
 * it covers none; and how long the walk is.
 *
 * @param walk - The walk.
 * @returns The point, and its length, km.
 */
const middleOf = (walk: Walk): { point: LngLat; lengthKm: number } => {
  const lengthKm = walk.reduce((total, { segment }) => total + segment.lengthKm, 0);
  let middle = required(walk[0], 'a segment walked').segment;
  let walked = 0;
  for (const { segment } of walk) {
    middle = segment;
    walked += segment.lengthKm;
    if (walked >= lengthKm / 2) break;
  }
  const { coordinates, distances, lengthKm: segmentKm } = middle;
  return { point: required(sliceAlong(coordinates, distances, segmentKm / 2).at(-1), 'a point on the segment'), lengthKm };
};

/**
 * The marks of each stretch closed for a spell: lines along it for its badges, and its pill, saying
 * when it is back, at the middle of its longest walk.
 *
 * @param stretches - The stretches.
 * @param resolved - Each line as drawn.
 * @param pausing - Track whose spell the step playing starts or ends.
 * @returns The badges' lines, and the pills.
 */
export const pauseFeatures = (
  stretches: readonly SpellStretch[],
  resolved: ReadonlyMap<LineId, ResolvedLine>,
  pausing: ReadonlySet<LineSegment>,
): { badges: PauseFeature[]; pills: PointFeature<PauseProperties>[] } => {
  const badges: PauseFeature[] = [];
  const pills: PointFeature<PauseProperties>[] = [];
  for (const { lineSegments, until } of stretches) {
    const line = required(resolved.get(required(lineSegments[0], 'a stretch of track').line), 'a line as drawn');
    const properties: PauseProperties = {
      color: line.color,
      ink: inkOn(line.color),
      label: backSaid(until),
      line: line.id,
      stepping: lineSegments.some(lineSegment => pausing.has(lineSegment)),
    };
    const walks = walksOf(lineSegments);
    for (const walk of walks) badges.push({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: pointsOf(walk) } });
    const middle = required(walks.map(middleOf).toSorted((first, second) => second.lengthKm - first.lengthKm)[0], 'a walk of the stretch');
    pills.push({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: middle.point } });
  }
  return { badges, pills };
};

/**
 * Where a segment leaves a station, and which way on screen, a unit: east, and down for south.
 *
 * @param segment - The segment, at the station.
 * @param station - The station, at one of its ends.
 * @returns The station's point on it, and the way, `[x, y]`.
 */
const leavingWay = (segment: TrackSegment, station: StationId): { from: LngLat; way: [number, number] } => {
  const forwards = segment.stationA === station;
  const ahead = sliceAlong(
    forwards ? segment.coordinates : segment.reversedCoordinates,
    forwards ? segment.distances : segment.reversedDistances,
    Math.min(LEAVING_KM, segment.lengthKm / 2),
  );
  const from = required(ahead[0], 'the station');
  const [east, north] = offsetKm(from, required(ahead.at(-1), 'a point along'));
  const length = Math.hypot(east, north);
  return { from, way: length > 0 ? [east / length, -north / length] : [0, -1] };
};

/**
 * The pause badges (‖) of the lines away from stations the rest of whose lines call: one a line, beside
 * the station's ring on the side its track leaves it, its paused track first, so the badge says which.
 *
 * @param partly - Each such station, and its lines away, as drawn, with the day each calls again.
 * @param lineSegmentsAt - The lines' track at a station.
 * @param resolved - Each line as drawn.
 * @param paused - Track drawn paused.
 * @param pausing - Track whose spell the step playing starts or ends.
 * @returns The badges.
 */
export const interchangePauseFeatures = (
  partly: ReadonlyMap<StationId, readonly AwayLine[]>,
  lineSegmentsAt: (station: StationId) => readonly LineSegment[],
  resolved: ReadonlyMap<LineId, ResolvedLine>,
  paused: ReadonlySet<LineSegment>,
  pausing: ReadonlySet<LineSegment>,
): PointFeature<InterchangePauseProperties>[] => {
  const badges: PointFeature<InterchangePauseProperties>[] = [];
  for (const [station, away] of partly)
    for (const { line } of away) {
      const track = lineSegmentsAt(station)
        .filter(lineSegment => resolved.get(lineSegment.line)?.id === line)
        .toSorted((first, second) => Number(paused.has(second)) - Number(paused.has(first)));
      const leaving = track[0];
      if (!leaving) continue;
      const { color } = required(resolved.get(leaving.line), 'a line as drawn');
      const { from, way } = leavingWay(leaving.segment, station);
      badges.push({
        type: 'Feature',
        properties: {
          color,
          ink: inkOn(color),
          line,
          stepping: track.some(lineSegment => pausing.has(lineSegment)),
          offset: [way[0] * INTERCHANGE_PAUSE_OFFSET, way[1] * INTERCHANGE_PAUSE_OFFSET],
        },
        geometry: { type: 'Point', coordinates: from },
      });
    }
  return badges;
};
