import type { ChangeInfo } from '@raillineage/network/facts.types';
import { lineId } from '@raillineage/schema/testing/ids';

/**
 * A change in the timeline: a red line opening, in June of its year.
 *
 * @param index - Its position.
 * @param year - Its year; `null` for a plan's.
 * @param change - What it has of its own.
 * @returns The change.
 */
export const changeAt = (index: number, year: number | null, change: Partial<ChangeInfo> = {}): ChangeInfo => ({
  index,
  kind: 'open',
  time: year === null ? null : Date.UTC(year, 5, 1),
  kicker: 'Opens',
  title: `Change ${index}`,
  detail: null,
  until: null,
  color: { light: '#000000', dark: '#000000' },
  line: lineId('red'),
  lineName: 'Red line',
  badge: null,
  stations: [],
  ...change,
});
