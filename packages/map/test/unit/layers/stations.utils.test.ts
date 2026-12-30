import { describe, expect, test } from 'vitest';
import { POP_IN_SECONDS, PULSE_GROWTH, PULSE_SECONDS } from '../../../src/layers/ids.constants';
import { popInAt, ringAt } from '../../../src/layers/stations.utils';
import { easeOutBack } from '../../../src/support/drawing.utils';

describe('StationsUtils', () => {
  describe('popInAt', () => {
    test('shows a station on the map before the step whole', () => {
      expect(popInAt(undefined)).toEqual({ scale: 1, opacity: 1 });
    });

    test('pops one in from nothing as the step gets there: showing in its first third, growing past its size and back, whole once it has', () => {
      expect([popInAt(-0.2), popInAt(0)]).toEqual([
        { scale: expect.closeTo(0), opacity: 0 },
        { scale: expect.closeTo(0), opacity: 0 },
      ]);
      expect(popInAt(POP_IN_SECONDS / 6)).toEqual({ scale: Math.max(0, easeOutBack(1 / 6)), opacity: expect.closeTo(0.5) });
      expect(popInAt(POP_IN_SECONDS / 3).opacity).toBeCloseTo(1);
      expect(popInAt(POP_IN_SECONDS * 0.6).scale).toBeGreaterThan(1);
      expect([popInAt(POP_IN_SECONDS), popInAt(POP_IN_SECONDS * 4)]).toEqual([
        { scale: 1, opacity: 1 },
        { scale: 1, opacity: 1 },
      ]);
    });
  });

  describe('ringAt', () => {
    test('rings a new station from its dot outwards, fading, once, over its length', () => {
      expect(ringAt(0, false)).toEqual({ radius: 1, opacity: 1 });
      expect(ringAt(PULSE_SECONDS * 0.75, false)).toEqual({ radius: expect.closeTo(1 + 0.75 * PULSE_GROWTH), opacity: expect.closeTo(0.25) });
    });

    test("closes a going station's in on it, fading, the other way", () => {
      expect(ringAt(0, true)).toEqual({ radius: 1 + PULSE_GROWTH, opacity: 1 });
      expect(ringAt(PULSE_SECONDS * 0.75, true)).toEqual({ radius: expect.closeTo(1 + 0.25 * PULSE_GROWTH), opacity: expect.closeTo(0.25) });
    });

    test('has none before the step gets there, nor once it has run its length', () => {
      expect([ringAt(-0.01, false), ringAt(PULSE_SECONDS, false), ringAt(PULSE_SECONDS * 2, true)]).toEqual([null, null, null]);
    });
  });
});
