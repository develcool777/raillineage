import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { namedStation, namedSummaries, stationNamerOf } from '~/utils/stationNames.utils';

/**
 * The tiny network on a date: its facts then.
 *
 * @param date - The date.
 * @param network - The network; the tiny one as it is without one.
 * @returns The network then.
 */
const factsOn = (date: string, network = tinyNetwork()) => {
  const facts = NetworkFacts.create(asCity(network), { today: toTimestamp('2026-01-01') });
  return facts.asOf(facts.playheads.on(toTimestamp(date)));
};

describe('StationNamesUtils', () => {
  describe('stationNamerOf', () => {
    test('names a station as it was called at the moment, in its other languages too', () => {
      expect(namedStation(stationNamerOf(factsOn('1915-01-01'), 'english'), stationId('d'))).toEqual({ id: 'd', name: 'Old D', otherNames: ['Старий Д'] });
      expect(namedStation(stationNamerOf(factsOn('1935-01-01'), 'english'), stationId('d'))).toEqual({ id: 'd', name: 'D', otherNames: ['Д'] });
    });

    test("leads with the station's own name where asked, English under it", () => {
      expect(namedStation(stationNamerOf(factsOn('1935-01-01'), 'local'), stationId('d'))).toEqual({ id: 'd', name: 'Д', otherNames: ['D'] });
    });
  });

  describe('namedSummaries', () => {
    test('lists the stations on the map by the names shown, not their ids, each with its colours', () => {
      const network = tinyNetwork();
      network.stations[stationId('a')]!.name = 'Zed';
      const then = factsOn('1935-01-01', network);
      const listed = namedSummaries(stationNamerOf(then, 'english'), then.stations());
      expect(listed.map(station => [station.id, station.name])).toEqual([
        ['b', 'B'],
        ['c', 'C'],
        ['d', 'D'],
        ['a', 'Zed'],
      ]);
      expect(listed.find(station => station.id === 'd')?.colors).toEqual([{ light: '#ff0000', dark: '#ff0000' }]);
    });
  });
});
