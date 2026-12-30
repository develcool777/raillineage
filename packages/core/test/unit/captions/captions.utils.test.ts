import { describe, expect, test } from 'vitest';
import { changeGlyphOf } from '../../../src/captions/captions.utils';
import { changeAt } from '../../support/factories/change.utils';

describe('CaptionsUtils', () => {
  describe('changeGlyphOf', () => {
    test("samples each change's status: opening, a plan's dashed, back in service, paused, gone, renamed", () => {
      const kinds = ['open', 'infill', 'resume', 'stationResume', 'identity', 'suspend', 'stationSuspend', 'close', 'stationClose', 'rename'] as const;
      expect(kinds.map(kind => changeGlyphOf(changeAt(0, 1900, { kind })))).toEqual([
        'opens',
        'opens',
        'service',
        'service',
        'service',
        'paused',
        'paused',
        'gone',
        'gone',
        'renamed',
      ]);
      expect([changeGlyphOf(changeAt(0, null)), changeGlyphOf(changeAt(0, null, { kind: 'infill' }))]).toEqual(['planned', 'planned']);
    });
  });
});
