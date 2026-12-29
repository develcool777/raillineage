import { asCity, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { NetworkIndex } from '../../../src/engine/index.service';
import { Timeline } from '../../../src/engine/timeline.service';
import { tinyNetwork } from '../../support/factories/tinyNetwork.utils';

describe('StationNames', () => {
  test("names a station renamed by its step, not its day: a rename waits for its turn among the day's", () => {
    const network = tinyNetwork();
    network.stations[stationId('b')]!.formerNames = [{ name: 'Old B', until: '1925-01-01' }];
    const timeline = new Timeline(new NetworkIndex(asCity(network)));
    const [first, second] = timeline.steps.filter(step => step.kind === 'rename');
    const named = (cursor: number) => [
      timeline.names.ofStation(stationId('b'), cursor, first!.time).name,
      timeline.names.ofStation(stationId('d'), cursor, first!.time).name,
    ];
    expect(named(first!.index)).toEqual(['Old B', 'Old D']);
    expect(named(second!.index)).toEqual(['B', 'Old D']);
    expect(named(second!.index + 1)).toEqual(['B', 'D']);
    // The clock before the day: the names it had, whatever the cursor.
    expect(timeline.names.ofStation(stationId('d'), second!.index + 1, toTimestamp('1924-06-01')).name).toBe('Old D');
  });
});
