import type { LineStatus } from '@raillineage/engine/facts.types';
import { yearOf } from '@raillineage/utils/date.utils';
import { closedUntil } from './stations.utils';

// What a line is, said: where its view would list its stops.

/**
 * What a line is at a moment, as its view says it where its stops would be: closed for a spell, until
 * when, as the map says a station or a stretch closed (`closedUntil`); not open yet; or closed for good,
 * the year it did.
 *
 * @param status - The line's status.
 * @returns "Open", "Closed until August 2006", "Closed", "Not open yet", "Closed in 1975".
 */
export const lineStatusSaid = (status: LineStatus): string => {
  switch (status.kind) {
    case 'open': {
      return 'Open';
    }
    case 'closed': {
      return closedUntil('Closed', status.until);
    }
    case 'notYet': {
      return 'Not open yet';
    }
    case 'gone': {
      return `Closed in ${yearOf(status.since)}`;
    }
  }
};
