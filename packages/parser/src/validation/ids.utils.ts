import type { City } from '../format/city.types';
import type { LineId, PlanId, StationId } from '../format/network.types';

/**
 * Whether a string names one of a city's stations: where a string from outside (an address)
 * becomes a station's id.
 *
 * @param city - The city.
 * @param id - The string.
 * @returns True if it is a station's id there.
 */
export const isStationIn = (city: City, id: string): id is StationId => Object.hasOwn(city.stations, id);

/**
 * Whether a string names one of a city's lines: where a string from outside becomes a line's id.
 *
 * @param city - The city.
 * @param id - The string.
 * @returns True if it is a line's id there.
 */
export const isLineIn = (city: City, id: string): id is LineId => Object.hasOwn(city.lines, id);

/**
 * Whether a string names one of a city's plans: where a string from outside becomes a plan's id.
 *
 * @param city - The city.
 * @param id - The string.
 * @returns True if it is a plan's id there.
 */
export const isPlanIn = (city: City, id: string): id is PlanId => Object.hasOwn(city.plans, id);
