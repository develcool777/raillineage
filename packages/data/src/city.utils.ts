import type { StoredCity } from '@raillineage/parser/files.types';
import { storedCities, storedCity } from '@raillineage/parser/stored.utils';

/**
 * The cities a command was asked for.
 *
 * @param id - A city's id, or none for every city.
 * @returns That city, or every city kept.
 * @throws {Error} For no city with the id.
 */
export const citiesNamed = (id: string | undefined): StoredCity[] => (id === undefined ? storedCities() : [storedCity(id)]);
