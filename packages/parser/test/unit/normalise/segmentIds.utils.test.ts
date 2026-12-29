import { describe, expect, test } from 'vitest';
import { segmentIdOf } from '../../../src/normalise/segmentIds.utils';
import { stationId } from '../../support/ids.utils';

describe('SegmentIdsUtils', () => {
  describe('segmentIdOf', () => {
    test('names a segment by its two stations, the same either way round, joined by a mark no id a file gives has', () => {
      expect(segmentIdOf(stationId('west'), stationId('east'))).toBe('east~west');
      expect(segmentIdOf(stationId('east'), stationId('west'))).toBe('east~west');
    });
  });
});
