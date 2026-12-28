import type { NameLead } from '@raillineage/core/names.types';
import { namesLed } from '@raillineage/core/names.utils';
import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, ChangeSubject, StepInfo } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import type { ChangeGlyph, ChangeGroup, ChangeMark, NamedChange } from '~/utils/changes.types';
import { decadeHeading, formatDay, formatDays } from '~/utils/format.utils';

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
 * A change named, as the app shows it: its line, and its stations each by its name as it was called
 * around the change, as the network answers it (`NetworkFacts.namesAt`), by the name the page shows first.
 *
 * @param facts - The network the change is in.
 * @param change - The change.
 * @param lead - Which of a line's and a station's names is said (`PAGE_NAME_LEAD`, `VIDEO_NAME_LEAD`).
 * @returns It, named.
 */
export const namedChangeOf = (facts: Pick<NetworkFacts, 'namesAt' | 'playheads'>, change: ChangeInfo, lead: NameLead): NamedChange => {
  const after = facts.playheads.after(change.index + 1);
  const name = (station: StationId) => namesLed(facts.namesAt(station, after), lead).name;
  const formerName = (station: StationId) => namesLed(facts.namesAt(station, facts.playheads.before(change.index)), lead).name;
  return {
    ...change,
    lineName: namesLed(change.lineNames, lead).name,
    title: subjectSaid(change.subject, name, formerName),
    stationNames: change.stations.map(name),
  };
};

/**
 * The changes under a heading for each decade, in order; a plan's last, under "Plan".
 *
 * @param changes - The timeline's changes, in order.
 * @returns Each decade with its changes.
 */
export const changesByDecade = (changes: NamedChange[]): ChangeGroup[] => {
  const groups: ChangeGroup[] = [];
  for (const change of changes) {
    const decade = decadeHeading(change.time);
    const group = groups.at(-1);
    if (group?.decade === decade) group.changes.push(change);
    else groups.push({ decade, changes: [change] });
  }
  return groups;
};

/**
 * A change's status sample, by what it does: opens, back in service, closed for a while or for good, a
 * name changed; a plan's opening drawn as plans are.
 *
 * @param change - The change.
 * @returns Its glyph.
 */
export const changeGlyphOf = (change: StepInfo): ChangeGlyph => {
  switch (change.kind) {
    case 'open':
    case 'infill': {
      return change.time === null ? 'planned' : 'opens';
    }
    case 'resume':
    case 'stationResume':
    case 'identity': {
      return 'service';
    }
    case 'suspend':
    case 'stationSuspend': {
      return 'paused';
    }
    case 'close':
    case 'stationClose': {
      return 'gone';
    }
    case 'rename': {
      return 'renamed';
    }
  }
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
export const captionMetaOf = (change: StepInfo, planName: string): string => {
  let when = planName;
  if (change.time !== null) when = change.until === null ? formatDay(change.time) : formatDays(change.time, change.until);
  return change.detail === null ? when : `${when} · ${change.detail}`;
};

/** How a change is marked where it is listed, by its status sample: a closure, for good or for a spell; a rename; an opening for the rest. */
const MARK_OF_GLYPH: Record<ChangeGlyph, ChangeMark> = {
  opens: 'opening',
  service: 'opening',
  planned: 'opening',
  paused: 'closure',
  gone: 'closure',
  renamed: 'rename',
};

/**
 * How a change is marked wherever it is listed, as its status sample says (`changeGlyphOf`).
 *
 * @param change - The change.
 * @returns Its mark.
 */
export const changeMarkOf = (change: StepInfo): ChangeMark => MARK_OF_GLYPH[changeGlyphOf(change)];
