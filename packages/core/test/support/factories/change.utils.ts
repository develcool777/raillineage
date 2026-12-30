import { lineId } from '@raillineage/parser/testing/ids';
import type { NamedChange } from '../../../src/wording/changes.types';

/**
 * A change in the timeline, said: a red line opening, in June of its year.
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
  subject: { kind: 'words', text: `Change ${index}` },
  extension: false,
  wholeLine: false,
  until: null,
  since: null,
  alsoOn: [],
  color: { light: '#000000', dark: '#000000' },
  line: lineId('red'),
  lineNames: { name: 'Red', fullName: null, otherNames: [] },
  badge: null,
  stations: [],
  kicker: 'Opens',
  detail: null,
  lineName: 'Red line',
  title: `Change ${index}`,
  stationNames: [],
  ...change,
});
