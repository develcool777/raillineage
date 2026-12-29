import { asCity, lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { collectDays } from '../../../src/engine/days.utils';
import { NetworkIndex } from '../../../src/engine/index.service';
import { StationStops } from '../../../src/engine/stops.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('DaysUtils', () => {
  describe('collectDays', () => {
    test("gathers a station's spell closed as a suspension until its last day on its first, and a return since its first on its last", () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = {
        ...network.stations[stationId('b')]!,
        suspended: { [lineId('red')]: [{ from: '1915-03-15', until: '1926-07-19' }] },
      };
      const days = collectDays(new NetworkIndex(asCity(network)), new StationStops());
      expect(days.get(toTimestamp('1915-03-15'))?.stationSuspends).toEqual([{ station: 'b', line: 'red', until: toTimestamp('1926-07-19') }]);
      expect(days.get(toTimestamp('1926-07-19'))?.stationResumes).toEqual([{ station: 'b', line: 'red', since: toTimestamp('1915-03-15') }]);
      expect(days.get(toTimestamp('1915-03-15'))?.stationCloses).toEqual([]);
    });

    test('gathers a return nobody has dated with no day', () => {
      const network = tinyNetwork();
      network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: [{ from: '2020-01-01' }] } };
      const days = collectDays(new NetworkIndex(asCity(network)), new StationStops());
      expect(days.get(toTimestamp('2020-01-01'))?.stationSuspends).toEqual([{ station: 'b', line: 'red', until: Infinity }]);
      expect(days.get(Infinity)?.stationResumes).toEqual([{ station: 'b', line: 'red', since: toTimestamp('2020-01-01') }]);
    });

    test('gathers a closing for good, an opening on a line already there, and a rename on their days', () => {
      const days = collectDays(new NetworkIndex(asCity(tinyNetwork())), new StationStops());
      expect(days.get(toTimestamp('1960-01-01'))?.stationCloses).toEqual([{ station: 'd', line: 'red' }]);
      expect(days.get(toTimestamp('1920-06-01'))?.infills).toEqual([{ station: 'c', line: 'red' }]);
      expect(days.get(toTimestamp('1925-01-01'))?.renames).toEqual([{ station: 'd' }]);
    });

    test('gathers a closing on 1 January 1970, whose timestamp is 0, as any other', () => {
      const network = tinyNetwork();
      // Within bounds: the tiny network's B–C segment, where blue runs.
      network.segments[1]!.lines[lineId('blue')]!.close = '1970-01-01';
      const days = collectDays(new NetworkIndex(asCity(network)), new StationStops());
      expect(days.get(toTimestamp('1970-01-01'))?.closes.map(lineSegment => lineSegment.line)).toContain('blue');
    });

    test('marks a line that passes a station, or reaches it only after it opened there, as never calling', () => {
      const network = tinyNetwork();
      network.stations[stationId('a')] = { ...network.stations[stationId('a')]!, passes: [lineId('pink')] };
      const stops = new StationStops();
      collectDays(new NetworkIndex(asCity(network)), stops);
      // Pink passes A; blue left C before C opened on it; red calls at C from its opening there.
      expect([stops.ever(stationId('a'), lineId('pink')), stops.ever(stationId('c'), lineId('blue')), stops.ever(stationId('c'), lineId('red'))]).toEqual([
        false,
        false,
        true,
      ]);
    });
  });
});
