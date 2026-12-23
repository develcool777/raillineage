import { lineId } from '@raillineage/schema/testing/ids';
import type { NamedChange } from '~/utils/changes.types';

/**
 * A change in the timeline, named: a red line opening, in June of its year.
 *
 * @param index - Its position.
 * @param year - Its year; `null` for a plan's.
 * @param change - What it has of its own.
 * @returns The change.
 */
export const changeAt = (index: number, year: number | null, change: Partial<NamedChange> = {}): NamedChange => ({
  index,
  kind: 'open',
  time: year === null ? null : Date.UTC(year, 5, 1),
  kicker: 'Opens',
  subject: { kind: 'words', text: `Change ${index}` },
  title: `Change ${index}`,
  detail: null,
  until: null,
  color: { light: '#000000', dark: '#000000' },
  line: lineId('red'),
  lineNames: { name: 'Red line', otherNames: [] },
  lineName: 'Red line',
  badge: null,
  stations: [],
  stationNames: [],
  says: null,
  ...change,
});
