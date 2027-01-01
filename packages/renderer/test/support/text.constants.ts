import { toIsoDate } from '@raillineage/utils/date.utils';
import type { MapText } from '../../src/transitMap.types';

/**
 * A day as the test text writes it: its ISO date, or `undated` for one nobody has said.
 *
 * @param time - The day, as a timestamp; `Infinity` or `null` for none.
 * @returns "1945-01-01", or "undated".
 */
const dayOf = (time: number | null): string => (time !== null && Number.isFinite(time) ? toIsoDate(time) : 'undated');

/**
 * The words a test's map draws, the apps' own being `core`'s: each station's names as the engine gives
 * them, English leading, and each sentence the facts it is said of, so a test reads what the map was
 * given to say and where it put it.
 */
export const PLAIN_TEXT: MapText = {
  names: names => names,
  status: (status, lineName) => {
    switch (status.kind) {
      case 'closed':
      case 'passing': {
        return `${status.kind} until ${dayOf(status.until)}`;
      }
      case 'partly': {
        return status.away.map(({ line, until }) => `${lineName(line)} away until ${dayOf(until)}`).join(', ');
      }
      case 'gone': {
        return `gone since ${dayOf(status.since)}`;
      }
    }
  },
  closed: until => `closed until ${dayOf(until)}`,
  change: change => (change.kind === 'stationSuspend' ? `${change.kind} until ${dayOf(change.until)}` : change.kind),
  reached: (name, minutes) => `${name} · ${Math.round(minutes)} min`,
};
