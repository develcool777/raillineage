import { pushTo } from '@raillineage/core/collection.utils';
import { DAY_MS, monthYearOf, YEAR_MS, yearOf } from '@raillineage/core/date.utils';
import { required } from '@raillineage/core/required.utils';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { StepInfo } from '../facts/facts.types';
import type { CaptionContext } from './caption.types';
import type {
  CloseStep,
  IdentityStep,
  InfillStep,
  OpenStep,
  RenameStep,
  ResumeStep,
  StationCloseStep,
  StationChange,
  StationResumeStep,
  StationStatus,
  StationSuspendStep,
  Step,
  SuspendStep,
} from './engine.types';
import type { NetworkIndex } from './index.service';

/** A station's change, as a caption says it: opening or closing, for good or for a spell. */
type StationStep = InfillStep | StationResumeStep | StationCloseStep | StationSuspendStep;

/** What a station renamed does, as a caption says it. */
const RENAMED = 'renamed';

/** What something closing does, for good or for a spell, as a caption says it. */
const CLOSES = 'closes';

/**
 * A station's name on a step's date.
 *
 * @param context - The network.
 * @param station - The station id.
 * @param time - When.
 * @returns Its display name then.
 */
const nameOn = (context: CaptionContext, station: StationId, time: number): string => context.index.stationName(station, time);

/**
 * An end of a stretch as a passenger knew it: the station itself where the line calls there, else the
 * nearest one along the line's track that it calls at (an extension leaving the line at a junction is
 * named from the station before it, one ending at a junction by the station after it); else the
 * station itself.
 *
 * @param context - The network.
 * @param station - The stretch's end.
 * @param line - The id of the line, as drawn.
 * @param cursor - The cursor the line is asked at.
 * @returns The station id.
 */
const stopNear = (context: CaptionContext, station: StationId, line: LineId, cursor: number): StationId => {
  const { index, timeline } = context;
  const onLine = (stop: StationId) =>
    index.lineSegmentsAt(stop).filter(lineSegment => timeline.isOpen(lineSegment, cursor) && timeline.drawnAs(lineSegment.line, cursor) === line);
  const seen = new Set([station]);
  // Read from its head, never shifted: a shift copies what is left each time.
  const queue = [station];
  let head = 0;
  while (head < queue.length) {
    // Within bounds: the loop's.
    const here = queue[head]!;
    head++;
    const lineSegments = onLine(here);
    if (lineSegments.some(lineSegment => timeline.servesStation(here, lineSegment.line, cursor))) return here;
    for (const { segment } of lineSegments) {
      const next = segment.stationA === here ? segment.stationB : segment.stationA;
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  return station;
};

/**
 * A count of something, said: "1 day", "17 months".
 *
 * @param count - How many.
 * @param unit - The unit, singular.
 * @returns It said.
 */
const counted = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`;

/**
 * Whole calendar months from one day to another: a month passed once the day of the month comes round.
 *
 * @param from - The first day.
 * @param until - The last.
 * @returns How many, rounded down.
 */
const monthsBetween = (from: number, until: number): number => {
  const start = new Date(from);
  const end = new Date(until);
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  return end.getUTCDate() < start.getUTCDate() ? months - 1 : months;
};

/** How long a spell lasts, in days, at least, to be said in weeks. */
const WEEKS_FROM_DAYS = 14;

/** How long a spell lasts, in days, at least, to be said in months. */
const MONTHS_FROM_DAYS = 13 * 7;

/** How long a spell lasts, in months, to be said in years. */
const YEARS_FROM_MONTHS = 24;

/**
 * How long something lasted, from its exact days, as a caption says it: in days under two weeks, in
 * weeks under 13, in months under two years, then in years to the half; each rounded down, never up
 * into the next unit.
 *
 * @param from - Its first day.
 * @param until - The day it ended.
 * @returns "9 days", "9 weeks", "6 months", "2½ years".
 */
export const durationSaid = (from: number, until: number): string => {
  const days = Math.floor((until - from) / DAY_MS);
  if (days < WEEKS_FROM_DAYS) return counted(Math.max(1, days), 'day');
  if (days < MONTHS_FROM_DAYS) return counted(Math.floor(days / 7), 'week');
  const months = monthsBetween(from, until);
  if (months < YEARS_FROM_MONTHS) return counted(months, 'month');
  const halves = Math.floor(months / 6);
  return `${Math.floor(halves / 2)}${halves % 2 === 1 ? '½' : ''} years`;
};

/**
 * When track closed for a spell is back, as the map writes it on the track: its month, however far
 * off, as stretches back months apart differ by it alone.
 *
 * @param until - The day its trains are back.
 * @returns "until August 2006".
 */
export const backSaid = (until: number): string => `until ${monthYearOf(until)}`;

/**
 * Something closed until a day, as the map says it: the day's month, as `backSaid` writes it; with
 * none, while only a plan dates it, as closed alone.
 *
 * @param what - What it is: "closed", "trains pass".
 * @param until - The day it is back.
 * @returns "closed until August 2006", or "closed".
 */
const closedUntil = (what: string, until: number): string => (Number.isFinite(until) ? `${what} ${backSaid(until)}` : what);

/**
 * Track or a station closed for a spell, as the map says it: on a stretch's pill, under a station's name.
 *
 * @param until - The day it is back.
 * @returns "closed until August 2006", or "closed".
 */
export const closedSaid = (until: number): string => closedUntil('closed', until);

/**
 * What a station is at a moment, as the map writes it under its name (`stationStatusAt`): closed for a
 * spell, until when; its trains passing, until when; which of its lines are away, by their short names,
 * those back on one day together; or the year it closed for good.
 *
 * @param index - The network, indexed: its lines' names.
 * @param status - The station's status.
 * @returns "closed until August 2006", "trains pass until May 2022", "Red closed until August 2006", "closed 1973".
 */
export const stationStatusSaid = (index: NetworkIndex, status: StationStatus): string => {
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
        .map(([until, lines]) => closedUntil(`${lines.map(line => index.lineOf(line).name).join(', ')} closed`, until))
        .join(' · ');
    }
    case 'gone': {
      return `closed ${yearOf(status.since)}`;
    }
  }
};

/**
 * A station closing for a spell, as its changes say it. Brief, its return the very next change, for how
 * long, as that is all there is to say; else until when, as more plays before it is back: its month
 * under two years, as `durationSaid` counts months, else its year. The verb alone for a return only a
 * plan dates.
 *
 * @param step - The spell's start.
 * @returns "closes for 2 months", "closes until August 2006", "closes until 1956", or "closes".
 */
const spellSaid = (step: StationSuspendStep): string => {
  const { time, until, brief } = step;
  if (!Number.isFinite(until)) return CLOSES;
  if (brief) return `${CLOSES} for ${durationSaid(time, until)}`;
  return `${CLOSES} until ${until - time < 2 * YEAR_MS ? monthYearOf(until) : yearOf(until)}`;
};

/** A change's caption, but for its date and its line, which `captionOf` adds. */
type Caption = Pick<StepInfo, 'kicker' | 'title' | 'detail' | 'until' | 'line' | 'stations'>;

/** What a closure for a spell is called. */
const CLOSED_FOR_WORKS = 'Closed for works';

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
 * A closure for a spell, said: its kicker with what it adds, what it lasts, and the day it ends, if dated.
 *
 * @param step - Its start.
 * @param wholeLine - Whether it leaves its line nothing open.
 * @returns Its kicker, detail and end.
 */
const spellParts = (step: SuspendStep | StationSuspendStep, wholeLine: boolean): Pick<Caption, 'kicker' | 'detail' | 'until'> => {
  const dated = Number.isFinite(step.until);
  const kicker = [CLOSED_FOR_WORKS, ...(wholeLine ? [WHOLE_LINE] : []), ...(dated ? [] : [NO_RETURN_DATE])].join(' · ');
  return { kicker, detail: dated ? durationSaid(step.time, step.until) : RETURN_NOT_ANNOUNCED, until: dated ? step.until : null };
};

/**
 * Whether a line, as drawn, runs on any track at a cursor.
 *
 * @param context - The network.
 * @param line - The id of the line, as drawn.
 * @param cursor - The cursor.
 * @returns Whether it does.
 */
const runsAt = (context: CaptionContext, line: LineId, cursor: number): boolean =>
  context.index.lineSegments.some(lineSegment => context.timeline.isOpen(lineSegment, cursor) && context.timeline.drawnAs(lineSegment.line, cursor) === line);

/**
 * A line opening, extended, or back after a spell suspended, from the first station it reaches to the last.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const openCaption = (step: OpenStep | ResumeStep, context: CaptionContext): Caption => {
  const { reach } = context.timeline.growths.growthOf(step);
  const name = (station: StationId) => nameOn(context, station, step.time);
  const opening = runsAt(context, step.line, step.index) ? 'Extended' : 'Opens';
  return {
    kicker: step.kind === 'resume' ? BACK_IN_SERVICE : opening,
    // Where it starts, on the line before it; where it ends, on the line it makes.
    title: `${name(stopNear(context, required(reach[0], 'first station reached').station, step.line, step.index))} – ${name(stopNear(context, required(reach.at(-1), 'last station reached').station, step.line, step.index + 1))}`,
    detail: step.kind === 'resume' ? `after ${durationSaid(step.since, step.time)}` : null,
    until: null,
    line: step.line,
    stations: reach.filter(reached => reached.isNew).map(reached => name(reached.station)),
  };
};

/**
 * A line's section closing for good, or suspended until it comes back, from the network that stays to
 * the far end: as an opening, by its ends, never by track it ran past without calling.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const closeCaption = (step: CloseStep | SuspendStep, context: CaptionContext): Caption => {
  const { reach } = context.timeline.growths.retreatOf(step);
  const name = (station: StationId) => nameOn(context, station, step.time);
  return {
    ...(step.kind === 'suspend' ? spellParts(step, !runsAt(context, step.line, step.index + 1)) : { kicker: CLOSED_FOR_GOOD, detail: null, until: null }),
    // Where it starts, on the line that stays; where it ends, on the line before it closes.
    title: `${name(stopNear(context, required(reach[0], 'first station left').station, step.line, step.index + 1))} – ${name(stopNear(context, required(reach.at(-1), 'last station left').station, step.line, step.index))}`,
    line: step.line,
    stations: [],
  };
};

/**
 * What a station does on its lines, as a caption says it.
 *
 * @param step - A station's opening or closing.
 * @returns "opens", "reopens after 11 years", "closes", "closes until 1926", "closes for 3 weeks".
 */
const stationVerb = (step: StationStep): string => {
  switch (step.kind) {
    case 'infill': {
      return 'opens';
    }
    case 'stationResume': {
      return `reopens after ${durationSaid(step.since, step.time)}`;
    }
    case 'stationClose': {
      return CLOSES;
    }
    case 'stationSuspend': {
      return spellSaid(step);
    }
  }
};

/**
 * What a station's change is called, and what it adds: how long it was closed, or is to be.
 *
 * @param step - A station's opening or closing.
 * @returns Its kicker, detail and end.
 */
const stationParts = (step: StationStep): Pick<Caption, 'kicker' | 'detail' | 'until'> => {
  switch (step.kind) {
    case 'infill': {
      return { kicker: 'New station', detail: null, until: null };
    }
    case 'stationResume': {
      return { kicker: BACK_IN_SERVICE, detail: `after ${durationSaid(step.since, step.time)}`, until: null };
    }
    case 'stationClose': {
      return { kicker: CLOSED_FOR_GOOD, detail: null, until: null };
    }
    case 'stationSuspend': {
      return spellParts(step, false);
    }
  }
};

/**
 * A station opening, or closing, on lines that run through it: for good, or for a spell. Its first
 * line is the caption's; the rest are named, as they would go unsaid.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const stationCaption = (step: StationStep, context: CaptionContext): Caption => {
  const lines = step.lines.map(line => context.timeline.drawnAs(line, step.index));
  const name = nameOn(context, step.station, step.time);
  const parts = stationParts(step);
  const others = lines.length > 1 ? `on the ${lines.map(line => context.index.lineName(line)).join(' and ')}` : null;
  return {
    ...parts,
    title: name,
    detail: [parts.detail, others].filter(said => said !== null).join(' · ') || null,
    line: required(lines[0], `line of a ${step.kind} step`),
    stations: step.kind === 'infill' || step.kind === 'stationResume' ? [name] : [],
  };
};

/**
 * Names in a sentence: "A", "A and B", "A, B and C".
 *
 * @param names - The names.
 * @returns Them said.
 */
const listed = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * Stations renamed on a day: one by its name the day before, and now; several by how many, and what
 * each is called now. On the first one's first line.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const renameCaption = (step: RenameStep, context: CaptionContext): Caption => {
  const first = required(step.renames[0], 'a station renamed');
  const { line } = required(context.index.lineSegmentsAt(first.station)[0], 'a line at a station renamed');
  const now = step.renames.map(({ station }) => nameOn(context, station, step.time));
  const one = step.renames.length === 1;
  return {
    kicker: 'Renamed',
    title: one ? `${nameOn(context, first.station, step.time - DAY_MS)} → ${now.join('')}` : `${step.renames.length} stations`,
    detail: one ? null : `now ${listed(now)}`,
    until: null,
    line,
    stations: now,
  };
};

/**
 * Lines drawn as their own, no longer as another: in the data's words.
 *
 * @param step - The step.
 * @returns Its caption.
 */
const identityCaption = (step: IdentityStep): Caption => ({
  kicker: 'Lines redrawn',
  title: step.text,
  detail: null,
  until: null,
  line: required(step.lines[0], 'line of an identity step'),
  stations: [],
});

/** The longest line name that can be a code, written in a badge in its colour rather than as a word. */
const BADGE_LENGTH = 3;

/**
 * A line's name where it is a code: short, and no word in it, its letters capitals (a letter and a
 * number, a letter alone; never "Red").
 *
 * @param name - The line's own name.
 * @returns It, for its badge; `null` for a word.
 */
const badgeOf = (name: string): string | null => (name.length <= BADGE_LENGTH && name === name.toUpperCase() ? name : null);

/**
 * A change's caption, without its line's name and colour.
 *
 * @param step - The change.
 * @param context - The network.
 * @returns Its caption.
 */
const captionPartsOf = (step: Step, context: CaptionContext): Caption => {
  switch (step.kind) {
    case 'open':
    case 'resume': {
      return openCaption(step, context);
    }
    case 'close':
    case 'suspend': {
      return closeCaption(step, context);
    }
    case 'rename': {
      return renameCaption(step, context);
    }
    case 'identity': {
      return identityCaption(step);
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend': {
      return stationCaption(step, context);
    }
  }
};

/**
 * A change in words, as its caption says it: what happened, to what, on which date, and for how long;
 * on its line, by name, by its code where it has one, and in its colour.
 *
 * @param step - The change.
 * @param context - The network.
 * @returns Its caption; a planned change has no date.
 */
export const captionOf = (step: Step, context: CaptionContext): StepInfo => {
  const parts = captionPartsOf(step, context);
  return {
    kind: step.kind,
    time: step.planned ? null : step.time,
    ...parts,
    color: context.index.colorOf(parts.line),
    lineName: context.index.lineName(parts.line),
    badge: badgeOf(context.index.lineOf(parts.line).name),
  };
};

/**
 * What a change does to each station it is about, in words, as its caption says it: a station opening
 * or closing on lines running through it, for good or for a spell; each station renamed on the day,
 * with the name it had. A change to a stretch, or to lines' colours, is about its line: none.
 *
 * @param step - The change.
 * @returns Its stations' changes, in the order it has them.
 */
export const stationChangesOf = (step: Step): StationChange[] => {
  switch (step.kind) {
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend': {
      return [{ station: step.station, kind: step.kind, said: stationVerb(step), formerName: null }];
    }
    case 'rename': {
      return step.renames.map(({ station, from }) => ({ station, kind: step.kind, said: RENAMED, formerName: from }));
    }
    case 'open':
    case 'resume':
    case 'close':
    case 'suspend':
    case 'identity': {
      return [];
    }
  }
};
