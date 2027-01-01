import { describe, expect, test } from 'vitest';
import { FrameSpan } from '../../../src/support/frameSpan.service';

describe('FrameSpan', () => {
  describe('elapsed', () => {
    test('counts from the first frame that draws it, however the frames fall', () => {
      const span = new FrameSpan();
      expect([span.elapsed(5000), span.elapsed(5016), span.elapsed(5016), span.elapsed(5100)]).toEqual([0, 16, 16, 100]);
    });
  });
});
