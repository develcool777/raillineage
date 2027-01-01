import type { ReachInfo } from '@raillineage/engine/facts.types';
import { stationId } from '@raillineage/parser/testing/ids';
import { describe, expect, test } from 'vitest';
import { reachGroups } from '~/features/explorer/reach/reach.utils';

/** A reach from A: B and C in the first band, D in the third, the second empty. */
const reach: ReachInfo = {
  from: stationId('a'),
  stations: [
    { id: stationId('b'), minutes: 4, band: 0 },
    { id: stationId('c'), minutes: 12, band: 0 },
    { id: stationId('d'), minutes: 40, band: 2 },
  ],
  bands: [
    { upTo: 15, color: '#000001' },
    { upTo: 30, color: '#000002' },
    { upTo: null, color: '#000003' },
  ],
  track: [],
};

describe('ReachUtils', () => {
  describe('reachGroups', () => {
    test('puts each station in its band, soonest first', () => {
      expect(reachGroups(reach).map(group => group.stations.map(station => station.id))).toEqual([['b', 'c'], [], ['d']]);
    });

    test('keeps every band, an empty one too, in order', () => {
      expect(reachGroups(reach).map(group => [group.position, group.band.color])).toEqual([
        [0, '#000001'],
        [1, '#000002'],
        [2, '#000003'],
      ]);
    });
  });
});
