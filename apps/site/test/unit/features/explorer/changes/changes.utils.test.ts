import type { NamedChange } from '@raillineage/core/changes.types';
import type { PlayClock, TimeState } from '@raillineage/core/clock.types';
import { changeAt } from '@raillineage/core/testing/change';
import { describe, expect, test } from 'vitest';
import { timeAt } from '@test/support/factories/timeState.utils';
import { changeRows, changeState, currentChangeIndex, findChanges } from '~/features/explorer/changes/changes.utils';
import { changesByDecade } from '~/utils/changes.utils';

const change = (index: number, year: number | null): NamedChange => changeAt(index, year);

const CHANGES = [change(0, 1863), change(1, 1868), change(2, 1933), change(3, 1933), change(4, null)];

/**
 * A clock standing where a time state says.
 *
 * @param time - What differs from today's.
 * @param playing - It plays.
 * @param step - The change playing; none unless given.
 * @returns The clock.
 */
const clockOf = (time: Partial<TimeState>, playing = false, step: number | null = null): PlayClock => ({
  at: 0,
  playing,
  time: timeAt(time),
  step,
  waited: null,
});

describe('ChangesUtils', () => {
  describe('findChanges', () => {
    test('finds the changes holding every word typed, in their title, what they name or their year, accents and case aside', () => {
      const changes = [
        { ...change(0, 1968), title: 'Victoria line opens', subtitle: 'Walthamstow Central – Highbury & Islington' },
        { ...change(1, 1969), title: 'Victoria line extended', subtitle: 'Warren Street – Victoria' },
        { ...change(2, 1990), title: 'Náměstí Míru renamed', subtitle: 'now Náměstí Míru' },
        change(3, null),
      ];
      expect(findChanges(changes, 'victoria 1968').map(found => found.index)).toEqual([0]);
      expect(findChanges(changes, '  VICTORIA ').map(found => found.index)).toEqual([0, 1]);
      expect(findChanges(changes, 'namesti miru').map(found => found.index)).toEqual([2]);
      expect(findChanges(changes, 'plan').map(found => found.index)).toEqual([3]);
      expect(findChanges(changes, '')).toBe(changes);
    });
  });

  describe('currentChangeIndex', () => {
    test('is the change playing, or the last played between two', () => {
      expect(currentChangeIndex(CHANGES, clockOf({ cursor: 2 }, true, 2))).toBe(2);
      expect(currentChangeIndex(CHANGES, clockOf({ cursor: 2 }, true))).toBe(1);
      expect(currentChangeIndex(CHANGES, null)).toBeNull();
    });

    test('is the last change of the year shown, once it has happened', () => {
      expect(currentChangeIndex(CHANGES, clockOf({ time: Date.UTC(1933, 11, 31), cursor: 4 }))).toBe(3);
      expect(currentChangeIndex(CHANGES, clockOf({ time: Date.UTC(1933, 0, 1), cursor: 2 }))).toBeNull();
      expect(currentChangeIndex(CHANGES, clockOf({ time: Date.UTC(1950, 0, 1), cursor: 4 }))).toBeNull();
    });

    test('is none in a plan', () => {
      expect(currentChangeIndex(CHANGES, clockOf({ inPlan: true, cursor: 5 }))).toBeNull();
    });
  });

  describe('changeState', () => {
    test('marks the changes the map has passed done, and the current one active', () => {
      expect([4, 5, 6].map(index => changeState(index, 5))).toEqual(['completed', 'active', undefined]);
    });

    test('marks a change done though the current one is not in the list searched', () => {
      expect([1, 3, 5].map(index => changeState(index, 4))).toEqual(['completed', 'completed', undefined]);
    });

    test('marks none with no current change', () => {
      expect(changeState(1, null)).toBeUndefined();
    });
  });

  describe('changeRows', () => {
    test('puts each decade’s heading over its first change, the last of each with no line on', () => {
      const rows = changeRows(changesByDecade(CHANGES));
      expect(rows.map(row => [row.change.index, row.heading ? row.decade : null, row.last])).toEqual([
        [0, '1860s', false],
        [1, null, true],
        [2, '1930s', false],
        [3, null, true],
        [4, 'Plan', true],
      ]);
      expect(new Set(rows.map(row => row.key)).size).toBe(rows.length);
    });
  });
});
