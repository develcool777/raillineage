import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { lineStatusSaid } from '../../../src/wording/lines.utils';

describe('LinesUtils', () => {
  describe('lineStatusSaid', () => {
    test('says a line closed for a spell until the month it is back, or closed alone while nobody has said', () => {
      expect(lineStatusSaid({ kind: 'closed', until: toTimestamp('2006-08-14') })).toBe('Closed until August 2006');
      expect(lineStatusSaid({ kind: 'closed', until: Infinity })).toBe('Closed');
    });

    test('says a line gone for good by the year it closed, and one still to come as not open yet', () => {
      expect(lineStatusSaid({ kind: 'gone', since: toTimestamp('1975-10-04') })).toBe('Closed in 1975');
      expect(lineStatusSaid({ kind: 'notYet' })).toBe('Not open yet');
      expect(lineStatusSaid({ kind: 'open' })).toBe('Open');
    });
  });
});
