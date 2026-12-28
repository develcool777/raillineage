import type { Network, SegmentLine } from '@raillineage/parser/network.types';
import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { fromEntriesOf } from '@raillineage/utils/collection.utils';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import { callDatesAt, stationStatusAt } from '../../../src/engine/stationStatus.utils';
import { Timeline } from '../../../src/engine/timeline.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

/**
 * The tiny network with green also on a branch from D to a station E of its own, from 1970.
 *
 * @param dates - Green's dates there after it opens: a spell, or its closing.
 * @returns The network.
 */
const withGreenBranch = (dates: Omit<SegmentLine, 'open'>): Network => {
  const network = tinyNetwork();
  network.stations[stationId('e')] = { name: 'E', coordinate: [0.0576, 51.5] };
  network.segments.push({
    stationA: stationId('d'),
    stationB: stationId('e'),
    lines: { [lineId('green')]: { open: '1970-01-01', ...dates } },
    coordinates: [
      [0.0432, 51.5],
      [0.0576, 51.5],
    ],
  });
  return network;
};

/**
 * Asks a network what a station is on a day.
 *
 * @param network - The network.
 * @returns The station's status on a day.
 */
const statusIn = (network: Network) => {
  const index = new NetworkIndex(network);
  const timeline = new Timeline(index);
  return (station: string, date: string) => stationStatusAt(index, timeline, stationId(station), timeline.cursorAt(toTimestamp(date)));
};

describe('stationStatus.utils', () => {
  test('a station its lines call at as usual has no status', () => {
    expect(statusIn(tinyNetwork())('a', '1935-01-01')).toBeNull();
  });

  test('a station some of its lines are away from for a spell is partly closed, until each is back', () => {
    const status = statusIn(tinyNetwork());
    // Blue is away from B – C 1940 – 1945; red calls at B throughout, and at C, where blue never called.
    expect(status('b', '1942-01-01')).toEqual({ kind: 'partly', away: [{ line: 'blue', until: toTimestamp('1945-01-01') }] });
    expect(status('c', '1942-01-01')).toBeNull();
    expect(status('b', '1946-01-01')).toBeNull();
  });

  test('a station no line calls at for a spell is closed until the first is back, its trains away or passing through', () => {
    const closed = statusIn(withGreenBranch({ suspended: [{ from: '1980-01-01', until: '1985-01-01' }] }));
    expect(closed('e', '1982-01-01')).toEqual({ kind: 'closed', until: toTimestamp('1985-01-01') });
    const network = tinyNetwork();
    const spell = [{ from: '1915-03-15', until: '1926-07-19' }];
    network.stations[stationId('b')] = { ...network.stations[stationId('b')]!, suspended: { [lineId('red')]: spell, [lineId('pink')]: spell } };
    expect(statusIn(network)('b', '1920-01-01')).toEqual({ kind: 'passing', until: toTimestamp('1926-07-19') });
  });

  test('a station its line is away from with no return dated is closed, not gone, and never said to have lost it', () => {
    const network = withGreenBranch({ suspended: [{ from: '2020-01-01' }] });
    expect(statusIn(network)('e', '2025-01-01')).toEqual({ kind: 'closed', until: Infinity });
    const index = new NetworkIndex(network);
    expect(callDatesAt(index, new Timeline(index), stationId('e')).get(lineId('green'))?.closed).toBeNull();
  });

  test('a station every line has left for good is gone since the last left: its track closed, or the station on its line', () => {
    const status = statusIn(withGreenBranch({ close: '1980-01-01' }));
    expect(status('e', '1975-01-01')).toBeNull();
    expect(status('e', '1985-01-01')).toEqual({ kind: 'gone', since: toTimestamp('1980-01-01') });
    // D closed on red in 1960; green, which came later, passes it.
    expect(status('d', '1975-01-01')).toEqual({ kind: 'gone', since: toTimestamp('1960-01-01') });
  });

  test("each line's dates at a station: when it first called, and when it stopped, if it has", () => {
    const index = new NetworkIndex(withGreenBranch({ close: '1980-01-01' }));
    const timeline = new Timeline(index);
    expect(fromEntriesOf(callDatesAt(index, timeline, stationId('e')))).toEqual({
      green: { opened: toTimestamp('1970-01-01'), closed: toTimestamp('1980-01-01') },
    });
    expect(callDatesAt(index, timeline, stationId('d')).get(lineId('red'))).toEqual({ opened: toTimestamp('1910-01-01'), closed: toTimestamp('1960-01-01') });
    expect(callDatesAt(index, timeline, stationId('a')).get(lineId('red'))?.closed).toBeNull();
  });
});
