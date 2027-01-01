import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, ChangeSubject } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { NamedChange } from './changes.types';
import { formatDay, formatDays } from './dates.utils';
import { closedForSaid, durationSaid } from './durations.utils';
import { lineNamesSaid } from './lines.utils';
import type { NameLead } from './names.types';
import { namesLed } from './names.utils';

/** What a closure for a spell is called. */
const TEMPORARILY_CLOSED = 'Temporarily closed';

/** What a closure for a spell adds when it leaves its line nothing open. */
const WHOLE_LINE = 'whole line';

/** What a closure for a spell adds when its return is not dated. */
const NO_RETURN_DATE = 'no return date';

/** What is said of a closure for a spell whose return is not dated. */
const RETURN_NOT_ANNOUNCED = 'return not announced';

/** What a line or a station back after a spell is said to be. */
const BACK_IN_SERVICE = 'Back in service';

/** What a line or a station closed for good is said to be. */
const CLOSED_FOR_GOOD = 'Closed for good';

/**
 * What happened, in a word or two: an opening, or an extension of a line already running; a closure for
 * a spell, with the whole line where it leaves none open and no return date where none is.
 *
 * @param change - The change.
 * @returns "Opens", "Extended", "Temporarily closed · whole line · no return date", "Renamed".
 */
const kickerOf = (change: ChangeInfo): string => {
  switch (change.kind) {
    case 'open': {
      return change.extension ? 'Extended' : 'Opens';
    }
    case 'resume':
    case 'stationResume': {
      return BACK_IN_SERVICE;
    }
    case 'close':
    case 'stationClose': {
      return CLOSED_FOR_GOOD;
    }
    case 'suspend':
    case 'stationSuspend': {
      return [TEMPORARILY_CLOSED, ...(change.wholeLine ? [WHOLE_LINE] : []), ...(change.until === null ? [NO_RETURN_DATE] : [])].join(' · ');
    }
    case 'infill': {
      return 'New station';
    }
    case 'rename': {
      return 'Renamed';
    }
    case 'identity': {
      return 'Lines redrawn';
    }
  }
};

/**
 * How long a closure for a spell lasts, or that its return is not announced; how long what is back was
 * closed, unless its return is not dated.
 *
 * @param change - The change.
 * @returns "9 weeks", "return not announced", "after 5 years"; `null` for a change that lasts nothing.
 */
const lastedOf = (change: ChangeInfo): string | null => {
  const { time, until, since } = change;
  switch (change.kind) {
    case 'suspend':
    case 'stationSuspend': {
      return time === null || until === null ? RETURN_NOT_ANNOUNCED : durationSaid(time, until);
    }
    case 'resume':
    case 'stationResume': {
      return since === null ? null : closedForSaid(since, time);
    }
    case 'open':
    case 'close':
    case 'infill':
    case 'stationClose':
    case 'rename':
    case 'identity': {
      return null;
    }
  }
};

/**
 * What else a change says: how long it lasts, or lasted; and a station's change on several lines, each
 * by its name in English as people say it (`lineNamesSaid`), as the sentence is.
 *
 * @param change - The change.
 * @returns "9 weeks", "after 11 years · on the Red line and Blue line"; `null` for nothing more.
 */
const detailOf = (change: ChangeInfo): string | null => {
  const lines = change.alsoOn.length > 0 ? `on the ${[change.lineNames, ...change.alsoOn].map(names => lineNamesSaid(names).name).join(' and ')}` : null;
  const said = [lastedOf(change), lines].filter(part => part !== null);
  return said.length > 0 ? said.join(' · ') : null;
};

/**
 * What a change happened to, in words: a stretch by its ends, a station, a station renamed from what it
 * was called to what it is, or lines redrawn in the data's words.
 *
 * @param subject - What it happened to, by its stations' ids.
 * @param name - A station's name as the change leaves it.
 * @param formerName - A station's name before the change.
 * @returns "B – Old D", "B", "Old D → D", or the data's words.
 */
const subjectSaid = (subject: ChangeSubject, name: (station: StationId) => string, formerName: (station: StationId) => string): string => {
  switch (subject.kind) {
    case 'stretch': {
      return `${name(subject.from)} – ${name(subject.to)}`;
    }
    case 'station': {
      return name(subject.station);
    }
    case 'renamed': {
      return `${formerName(subject.station)} → ${name(subject.station)}`;
    }
    case 'words': {
      return subject.text;
    }
  }
};

/**
 * A change said, as an app shows it: what happened and what else is said of it, its line, and its
 * stations each by its name as it was called around the change, as the network answers it
 * (`NetworkFacts.namesAt`), by the name the page shows first.
 *
 * @param facts - The network the change is in.
 * @param change - The change, in facts.
 * @param lead - Which of a line's and a station's names leads.
 * @returns It, said.
 */
export const namedChangeOf = (facts: Pick<NetworkFacts, 'namesAt' | 'playheads'>, change: ChangeInfo, lead: NameLead): NamedChange => {
  const after = facts.playheads.after(change.index + 1);
  const name = (station: StationId) => namesLed(facts.namesAt(station, after), lead).name;
  const formerName = (station: StationId) => namesLed(facts.namesAt(station, facts.playheads.before(change.index)), lead).name;
  return {
    ...change,
    kicker: kickerOf(change),
    detail: detailOf(change),
    lineName: namesLed(lineNamesSaid(change.lineNames), lead).name,
    title: subjectSaid(change.subject, name, formerName),
    stationNames: change.stations.map(name),
  };
};

/**
 * What a change did, on which line, where it is listed: "Red line · Extended".
 *
 * @param change - The change.
 * @returns Its heading.
 */
export const changeHeadingOf = (change: NamedChange): string => `${change.lineName} · ${change.kicker}`;

/**
 * What a change happened to, where it is listed under its heading, with what else it says.
 *
 * @param change - The change.
 * @returns "C – B · after 5 years", or "B – Old D".
 */
export const changeSubjectOf = (change: NamedChange): string => (change.detail === null ? change.title : `${change.title} · ${change.detail}`);

/**
 * What a caption says happened: the line goes without saying beside its badge, but is named where its
 * name is a word, too long for one.
 *
 * @param change - The change.
 * @returns "Temporarily closed", or "Red line · Temporarily closed".
 */
export const captionKickerOf = (change: NamedChange): string => (change.badge === null ? changeHeadingOf(change) : change.kicker);

/**
 * When a change was, and how long it lasted: its day, or the span of a temporary closure whose return
 * is dated; a plan's by the plan's name.
 *
 * @param change - The change.
 * @param planName - The plan's name, for a change it plans.
 * @returns "12 June – 20 August 2006 · 9 weeks", "20 August 2006 · after 9 weeks", "2 May 1896".
 */
export const captionMetaOf = (change: NamedChange, planName: string): string => {
  let when = planName;
  if (change.time !== null) when = change.until === null ? formatDay(change.time) : formatDays(change.time, change.until);
  return change.detail === null ? when : `${when} · ${change.detail}`;
};
