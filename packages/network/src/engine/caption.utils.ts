import { pushTo } from '@raillineage/core/collection.utils';
import { DAY_MS, monthYearOf, YEAR_MS, yearOf } from '@raillineage/core/date.utils';
import { required } from '@raillineage/core/required.utils';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { LineColor, StepInfo } from '../facts/facts.types';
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
 * The colour a line is drawn in once a step has happened: its own, or the line it is drawn as then.
 *
 * @param context - The network.
 * @param step - The step.
 * @param line - The line id.
 * @returns The line it is drawn as, and its colour.
 */
const drawnAs = (context: CaptionContext, step: Step, line: LineId): { id: LineId; color: LineColor } => {
  const id = context.timeline.drawnAs(line, step.index);
  return { id, color: context.index.colorOf(id) };
};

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
 * A count of something, said: "1 month", "17 months".
 *
 * @param count - How many.
 * @param unit - The unit, singular.
 * @returns It said.
 */
const counted = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`;

/**
 * How long a spell lasted, as a caption says it: in weeks under a month, in months under two years,
 * else in years.
 *
 * @param length - Its length, ms.
 * @returns "3 weeks", "17 months", "4 years".
 */
export const spellLength = (length: number): string => {
  const month = YEAR_MS / 12;
  if (length < month) return counted(Math.max(1, Math.round(length / (7 * DAY_MS))), 'week');
  const months = Math.round(length / month);
  return months < 24 ? counted(months, 'month') : counted(Math.round(length / YEAR_MS), 'year');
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
      return closedUntil('closed', status.until);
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
 * Something closing for a spell, as a caption says it. Brief, its return the very next change, for how
 * long, as that is all there is to say; else until when, as more plays before it is back: its month
 * under two years, as `spellLength` counts months, else its year. The verb alone for a return only a
 * plan dates.
 *
 * @param step - The spell's start.
 * @returns "closes for 2 months", "closes until August 2006", "closes until 1956", or "closes".
 */
const spellSaid = (step: SuspendStep | StationSuspendStep): string => {
  const { time, until, brief } = step;
  if (!Number.isFinite(until)) return CLOSES;
  if (brief) return `${CLOSES} for ${spellLength(until - time)}`;
  return `${CLOSES} until ${until - time < 2 * YEAR_MS ? monthYearOf(until) : yearOf(until)}`;
};

/**
 * A line opening, extended, or back after a spell suspended, from the first station it reaches to the last.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const openCaption = (step: OpenStep | ResumeStep, context: CaptionContext): Omit<StepInfo, 'time'> => {
  const { index, timeline } = context;
  const { reach } = timeline.growths.growthOf(step);
  const existed = index.lineSegments.some(
    lineSegment => timeline.isOpen(lineSegment, step.index) && timeline.drawnAs(lineSegment.line, step.index) === step.line,
  );
  let verb = existed ? 'extended' : 'opens';
  if (step.kind === 'resume') verb = `reopens after ${spellLength(step.time - step.since)}`;
  const name = (station: StationId) => nameOn(context, station, step.time);
  return {
    kind: step.kind,
    title: `${index.lineName(step.line)} ${verb}`,
    // Where it starts, on the line before it; where it ends, on the line it makes.
    subtitle: `${name(stopNear(context, required(reach[0], 'first station reached').station, step.line, step.index))} – ${name(stopNear(context, required(reach.at(-1), 'last station reached').station, step.line, step.index + 1))}`,
    color: index.colorOf(step.line),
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
const closeCaption = (step: CloseStep | SuspendStep, context: CaptionContext): Omit<StepInfo, 'time'> => {
  const { reach } = context.timeline.growths.retreatOf(step);
  const name = (station: StationId) => nameOn(context, station, step.time);
  const verb = step.kind === 'suspend' ? spellSaid(step) : CLOSES;
  return {
    kind: step.kind,
    title: `${context.index.lineName(step.line)}: section ${verb}`,
    // Where it starts, on the line that stays; where it ends, on the line before it closes.
    subtitle: `${name(stopNear(context, required(reach[0], 'first station left').station, step.line, step.index + 1))} – ${name(stopNear(context, required(reach.at(-1), 'last station left').station, step.line, step.index))}`,
    color: context.index.colorOf(step.line),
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
      return `reopens after ${spellLength(step.time - step.since)}`;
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
 * A station opening, or closing, on lines that run through it: for good, or for a spell.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const stationCaption = (step: StationStep, context: CaptionContext): Omit<StepInfo, 'time'> => {
  const lines = step.lines.map(line => drawnAs(context, step, line));
  const name = nameOn(context, step.station, step.time);
  const first = required(lines[0], `line of a ${step.kind} step`);
  return {
    kind: step.kind,
    title: `${name} ${stationVerb(step)}`,
    subtitle: `on the ${lines.map(line => context.index.lineName(line.id)).join(' and ')}`,
    color: first.color,
    line: first.id,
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
 * each is called now. In the colour of the first one's first line.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const renameCaption = (step: RenameStep, context: CaptionContext): Omit<StepInfo, 'time'> => {
  const first = required(step.renames[0], 'a station renamed');
  const { line } = required(context.index.lineSegmentsAt(first.station)[0], 'a line at a station renamed');
  const now = step.renames.map(({ station }) => nameOn(context, station, step.time));
  return {
    kind: 'rename',
    title: step.renames.length === 1 ? `${nameOn(context, first.station, step.time - DAY_MS)} ${RENAMED}` : `${step.renames.length} stations ${RENAMED}`,
    subtitle: `now ${listed(now)}`,
    color: context.index.colorOf(line),
    line,
    stations: now,
  };
};

/**
 * Lines drawn as their own, no longer as another.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its caption.
 */
const identityCaption = (step: IdentityStep, context: CaptionContext): Omit<StepInfo, 'time'> => {
  const line = required(step.lines[0], 'line of an identity step');
  return { kind: 'identity', title: step.text, color: context.index.colorOf(line), line, stations: [] };
};

/**
 * A change in words, as its caption says it: what happened, where, on which date, in its line's colour.
 *
 * @param step - The change.
 * @param context - The network.
 * @returns Its caption; a planned change has no date.
 */
export const captionOf = (step: Step, context: CaptionContext): StepInfo => {
  const time = step.planned ? null : step.time;
  switch (step.kind) {
    case 'open':
    case 'resume': {
      return { time, ...openCaption(step, context) };
    }
    case 'close':
    case 'suspend': {
      return { time, ...closeCaption(step, context) };
    }
    case 'rename': {
      return { time, ...renameCaption(step, context) };
    }
    case 'identity': {
      return { time, ...identityCaption(step, context) };
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend': {
      return { time, ...stationCaption(step, context) };
    }
  }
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
