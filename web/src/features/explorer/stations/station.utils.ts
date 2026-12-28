import type { LineDirection, StopToward } from '@raillineage/network/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import { firstDifference } from '@raillineage/utils/collection.utils';
import type { StationGroup, StationRow, StripStop } from '~/features/explorer/stations/station.types';
import type { NamedSummary, StationNamer } from '~/utils/stationNames.types';
import { byName } from '~/utils/stationNames.utils';

/**
 * A name as a search compares it: lower case, accents and apostrophes dropped, so "kings cross"
 * finds "King's Cross" and "namesti miru" finds "Náměstí Míru".
 *
 * @param text - A name or a query.
 * @returns The text, folded.
 */
export const foldName = (text: string): string =>
  text
    .normalize('NFD')
    .replaceAll(/[̀-ͯ]/g, '')
    .replaceAll(/['’ʼ.]/g, '')
    .toLowerCase()
    .trim();

/**
 * The stations whose name, in any language, holds a query: those it begins first, then those with
 * a word it begins, then the rest, each by name.
 *
 * @param stations - The stations to look through.
 * @param query - What was typed.
 * @param limit - How many to return at most.
 * @returns The matches, best first; none for an empty query.
 */
export const findStations = (stations: NamedSummary[], query: string, limit: number): NamedSummary[] => {
  const wanted = foldName(query);
  if (!wanted) return [];
  const ranked = stations
    .map(station => {
      const names = [station.name, ...station.otherNames].map(foldName);
      // Best when a name begins with the query; then when a word of it does; then anywhere.
      if (names.some(name => name.startsWith(wanted))) return { station, rank: 0 };
      if (names.some(name => name.includes(` ${wanted}`))) return { station, rank: 1 };
      return { station, rank: names.some(name => name.includes(wanted)) ? 2 : null };
    })
    .filter((entry): entry is { station: NamedSummary; rank: number } => entry.rank !== null);
  return ranked
    .toSorted((first, second) => firstDifference(first.rank - second.rank, byName(first.station, second.station)))
    .slice(0, limit)
    .map(entry => entry.station);
};

/**
 * What a station search lists: the stations a query finds, best first; before anything is typed,
 * every station A to Z, to scroll through.
 *
 * @param stations - The stations to choose from.
 * @param query - What was typed.
 * @returns The stations listed.
 */
export const stationChoices = (stations: NamedSummary[], query: string): NamedSummary[] =>
  foldName(query) ? findStations(stations, query, stations.length) : stations.toSorted(byName);

/**
 * The stations A to Z, under the first letter of their names (accents dropped, so "Náměstí" is
 * under N).
 *
 * @param stations - The stations on the map.
 * @returns Each letter with its stations, in order.
 */
export const stationsByLetter = (stations: NamedSummary[]): StationGroup[] => {
  const groups: StationGroup[] = [];
  const sorted = stations.toSorted(byName);
  for (const station of sorted) {
    const letter = (foldName(station.name).charAt(0) || '#').toUpperCase();
    const group = groups.at(-1);
    if (group?.letter === letter) group.stations.push(station);
    else groups.push({ letter, stations: [station] });
  }
  return groups;
};

/**
 * The Stations list as rows, one a station: the first of each letter under its heading; what a
 * search found (no letter) under none.
 *
 * @param groups - The stations under their letters, in order.
 * @returns The rows, each with a key of its own.
 */
export const stationRows = (groups: StationGroup[]): StationRow[] =>
  groups.flatMap(({ letter, stations }) =>
    stations.map((station, position) => ({ key: station.id, station, letter, heading: letter !== '' && position === 0 })),
  );

/**
 * The piece of a line a station's view draws, in the line's order: the stop before, the station,
 * the stop after, each beside where the line goes on past it. At an end there is no stop that way,
 * and the station itself says so.
 *
 * @param direction - The stops either side on one run of the line.
 * @param here - The station.
 * @param names - How stations are named.
 * @returns The rows, top to bottom.
 */
export const stripAround = (direction: LineDirection, here: StationId, names: StationNamer): StripStop[] => {
  const beside = (stop: StopToward): StripStop => ({
    id: stop.id,
    name: names(stop.id).name,
    here: false,
    note: stop.towards ? `towards ${names(stop.towards).name}` : 'end of the line',
  });
  const atEnd = !direction.previous || !direction.next;
  return [
    ...(direction.previous ? [beside(direction.previous)] : []),
    { id: here, name: names(here).name, here: true, note: atEnd ? 'end of the line' : '' },
    ...(direction.next ? [beside(direction.next)] : []),
  ];
};
