import type { LineNames, LineStatus } from '@raillineage/engine/facts.types';
import { yearOf } from '@raillineage/utils/date.utils';
import { closedUntil } from './stations.utils';

// A line, said: its names as people say them, and what it is where its view would list its stops.

/**
 * A line's names as people say them: in English, its full name where it has one, else its own followed by
 * "line"; then its names in the network's other languages, as the network writes them, in full. Which leads
 * is for the page (`namesLed`).
 *
 * @param line - A line's names (`LineNames`), and whatever else it is: a line of a list, a station's, a change's.
 * @returns It, its English name said in full: "Red line", or its full name, "Red Light Railway".
 */
export const lineNamesSaid = <Named extends LineNames>(line: Named): Named => ({ ...line, name: line.fullName ?? `${line.name} line` });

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
