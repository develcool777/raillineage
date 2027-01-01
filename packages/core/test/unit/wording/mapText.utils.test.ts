import { lineId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { mapTextOf } from '../../../src/wording/mapText.utils';

describe('MapTextUtils', () => {
  describe('mapTextOf', () => {
    test('names a station on the map with the name the page shows first leading, the others after it', () => {
      const names = { name: 'D', otherNames: ['Д'] };
      expect(mapTextOf('english').names(names)).toEqual({ name: 'D', otherNames: ['Д'] });
      expect(mapTextOf('local').names(names)).toEqual({ name: 'Д', otherNames: ['D'] });
    });

    test("says the map's sentences in English whichever name leads: a station's status and change, a closed stretch, a reach", () => {
      const text = mapTextOf('local');
      const august = toTimestamp('2006-08-20');
      expect([
        text.status({ kind: 'partly', away: [{ line: lineId('red'), until: august }] }, () => 'Red'),
        text.closed(august),
        text.change({ kind: 'stationClose', station: stationId('d') }),
        text.reached('Д', 112),
      ]).toEqual(['Red closed until August 2006', 'closed until August 2006', 'closes', 'Д · 1 h 52 min']);
    });
  });
});
