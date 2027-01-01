import type { StationChange, StationStatus } from '@raillineage/engine/facts.types';
import type { LineId } from '@raillineage/parser/network.types';
import { pushTo } from '@raillineage/utils/collection.utils';
import { yearOf } from '@raillineage/utils/date.utils';
import { monthYearOf } from './dates.utils';
import { closedForSaid, durationSaid, formatMinutes, saidInYears } from './durations.utils';

// What the map says at a station: what it is, what a change does to it, how long a reach takes there.

/** What something closing does, for good or for a spell, as a station's card says it. */
const CLOSES = 'closes';

/**
 * Something closed until a day, as the map says it: the day's month, however far off, as stretches back
 * months apart differ by it alone; with none, nobody having said when, as closed alone.
 *
 * @param what - What it is: "closed", "trains pass".
 * @param until - The day it is back; `Infinity` while nobody has said.
 * @returns "closed until August 2006", or "closed".
 */
export const closedUntil = (what: string, until: number): string => (Number.isFinite(until) ? `${what} until ${monthYearOf(until)}` : what);

/**
 * Track or a station closed for a spell, as the map says it: on a stretch's pill, under a station's name.
 *
 * @param until - The day it is back; `Infinity` while nobody has said.
 * @returns "closed until August 2006", or "closed".
 */
export const closedSaid = (until: number): string => closedUntil('closed', until);

/**
 * What a station is at a moment, as the map writes it under its name: closed for a spell, until when;
 * its trains passing, until when; which of its lines are away, by their own names, those back on one
 * day together; or the year it closed for good.
 *
 * @param status - The station's status.
 * @param lineName - A line's own name, short: "Red".
 * @returns "closed until August 2006", "trains pass until May 2022", "Red closed until August 2006", "closed 1973".
 */
export const stationStatusSaid = (status: StationStatus, lineName: (line: LineId) => string): string => {
  switch (status.kind) {
    case 'closed': {
      return closedSaid(status.until);
    }
    case 'passing': {
      return closedUntil('trains pass', status.until);
    }
    case 'partly': {
      const byDay = new Map<number, LineId[]>();
      for (const { line, until } of status.away) pushTo(byDay, until, line);
      return [...byDay]
        .toSorted(([first], [second]) => first - second)
        .map(([until, lines]) => closedUntil(`${lines.map(lineName).join(', ')} closed`, until))
        .join(' · ');
    }
    case 'gone': {
      return `closed ${yearOf(status.since)}`;
    }
  }
};

/**
 * A station closing for a spell, as its card says it. Brief, its return the very next change, for how
 * long, as that is all there is to say; else until when, as more plays before it is back: its month
 * while `durationSaid` would count it in months, else its year. The verb alone for a return nobody has
 * dated.
 *
 * @param change - The spell's start.
 * @returns "closes for 2 months", "closes until August 2006", "closes until 1956", or "closes".
 */
const spellSaid = ({ time, until, brief }: Extract<StationChange, { kind: 'stationSuspend' }>): string => {
  if (until === null) return CLOSES;
  if (brief) return `${CLOSES} for ${durationSaid(time, until)}`;
  return `${CLOSES} until ${saidInYears(time, until) ? yearOf(until) : monthYearOf(until)}`;
};

/**
 * What a change does to a station of its own, as its card on the map says it.
 *
 * @param change - The station's change.
 * @returns "reopens after 11 years", "closes", "closes until 1926", "closes for 3 weeks", "renamed".
 */
export const stationChangeSaid = (change: StationChange): string => {
  switch (change.kind) {
    case 'stationResume': {
      const closedFor = closedForSaid(change.since, change.time);
      return closedFor === null ? 'reopens' : `reopens ${closedFor}`;
    }
    case 'stationClose': {
      return CLOSES;
    }
    case 'stationSuspend': {
      return spellSaid(change);
    }
    case 'rename': {
      return 'renamed';
    }
  }
};

/**
 * A station a reach gets to, as the map names it: by the name leading, and how long it takes there.
 *
 * @param name - Its name, the one leading.
 * @param minutes - How long it takes there.
 * @returns "<station> · 12 min", "<station> · 1 h 52 min".
 */
export const reachedSaid = (name: string, minutes: number): string => `${name} · ${formatMinutes(minutes)}`;
