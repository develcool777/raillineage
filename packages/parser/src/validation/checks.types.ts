import type { LngLat } from '@raillineage/utils/geometry.types';
import type { CitySegmentLine } from '../format/city.types';

/** A line's track leaving a station, from the station's end, and when the line runs on it: `null` for a plan's, which runs whenever the line does. */
export type TrackOut = { track: LngLat[]; dates: CitySegmentLine | null };
