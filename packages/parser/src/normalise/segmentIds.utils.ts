import { byCodeUnits } from '@raillineage/utils/text.utils';
import type { SegmentId, StationId } from '../format/network.types';

/**
 * A segment's id where its stations name it, as they do every segment's but where two stations are joined
 * by more than one (`Segment.id`): theirs, in code-unit order, so the same either way round, joined by a
 * `~`, which no id a file gives has.
 *
 * @param stationA - One end.
 * @param stationB - The other.
 * @returns The id.
 */
export const segmentIdOf = (stationA: StationId, stationB: StationId): SegmentId => [stationA, stationB].toSorted(byCodeUnits).join('~') as SegmentId;
