import type { LineId, StationId } from '@raillineage/parser/network.types';
import { required } from '@raillineage/utils/required.utils';
import type { StationChange, StepInfo } from '../facts/facts.types';
import type { ChangeContext } from './changes.types';
import type {
  CloseStep,
  IdentityStep,
  InfillStep,
  OpenStep,
  RenameStep,
  ResumeStep,
  StationCloseStep,
  StationResumeStep,
  StationSuspendStep,
  Step,
  SuspendStep,
} from './engine.types';
import { lineNamesOf } from './names.utils.ts';

// A change in facts, for whoever shows it to say: what it did, to what, and what else is so of it.

/** A station's change: opening or closing on lines running through it, for good or for a spell. */
type StationStep = InfillStep | StationResumeStep | StationCloseStep | StationSuspendStep;

/** A change's facts, but for its kind, its date, its line's names and colour, which `changeOf` adds. */
type ChangeFacts = Pick<StepInfo, 'subject' | 'extension' | 'wholeLine' | 'until' | 'since' | 'alsoOn' | 'line' | 'stations'>;

/** What a change is not, unless it says so: an extension, a spell, a return, a station's on several lines. */
const PLAIN: Pick<StepInfo, 'extension' | 'wholeLine' | 'until' | 'since'> = { extension: false, wholeLine: false, until: null, since: null };

/**
 * A day as an answer gives it: one nobody has dated (`Infinity`), a plan's or a return not announced, as none.
 *
 * @param time - The day, as a timestamp.
 * @returns It; `null` for none.
 */
const datedOrNull = (time: number): number | null => (Number.isFinite(time) ? time : null);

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
const stopNear = (context: ChangeContext, station: StationId, line: LineId, cursor: number): StationId => {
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
 * Whether a line, as drawn, runs on any track at a cursor.
 *
 * @param context - The network.
 * @param line - The id of the line, as drawn.
 * @param cursor - The cursor.
 * @returns Whether it does.
 */
const runsAt = (context: ChangeContext, line: LineId, cursor: number): boolean =>
  context.index.lineSegments.some(lineSegment => context.timeline.isOpen(lineSegment, cursor) && context.timeline.drawnAs(lineSegment.line, cursor) === line);

/**
 * A line opening, extending one already running, or back after a spell suspended, from the first
 * station it reaches to the last.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its facts.
 */
const openFacts = (step: OpenStep | ResumeStep, context: ChangeContext): ChangeFacts => {
  const { reach } = context.timeline.growths.growthOf(step);
  return {
    ...PLAIN,
    // Where it starts, on the line before it; where it ends, on the line it makes.
    subject: {
      kind: 'stretch',
      from: stopNear(context, required(reach[0], 'first station reached').station, step.line, step.index),
      to: stopNear(context, required(reach.at(-1), 'last station reached').station, step.line, step.index + 1),
    },
    extension: step.kind === 'open' && runsAt(context, step.line, step.index),
    since: step.kind === 'resume' ? step.since : null,
    alsoOn: [],
    line: step.line,
    stations: reach.filter(reached => reached.isNew).map(reached => reached.station),
  };
};

/**
 * A line's section closing for good, or suspended until it comes back, from the network that stays to
 * the far end: as an opening, by its ends, never by track it ran past without calling.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its facts.
 */
const closeFacts = (step: CloseStep | SuspendStep, context: ChangeContext): ChangeFacts => {
  const { reach } = context.timeline.growths.retreatOf(step);
  return {
    ...PLAIN,
    ...(step.kind === 'suspend' && { wholeLine: !runsAt(context, step.line, step.index + 1), until: datedOrNull(step.until) }),
    // Where it starts, on the line that stays; where it ends, on the line before it closes.
    subject: {
      kind: 'stretch',
      from: stopNear(context, required(reach[0], 'first station left').station, step.line, step.index + 1),
      to: stopNear(context, required(reach.at(-1), 'last station left').station, step.line, step.index),
    },
    alsoOn: [],
    line: step.line,
    stations: [],
  };
};

/**
 * A station opening, or closing, on lines that run through it: for good, or for a spell. Its first
 * line is the change's; the rest are said too, as they would go unsaid.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its facts.
 */
const stationFacts = (step: StationStep, context: ChangeContext): ChangeFacts => {
  const [first, ...others] = step.lines.map(line => context.timeline.drawnAs(line, step.index));
  return {
    ...PLAIN,
    subject: { kind: 'station', station: step.station },
    until: step.kind === 'stationSuspend' ? datedOrNull(step.until) : null,
    since: step.kind === 'stationResume' ? step.since : null,
    alsoOn: others.map(line => lineNamesOf(context.index.lineOf(line))),
    line: required(first, `line of a ${step.kind} step`),
    stations: step.kind === 'infill' || step.kind === 'stationResume' ? [step.station] : [],
  };
};

/**
 * A station renamed: named by whoever shows it, as it was called before its step and after. On its first line.
 *
 * @param step - The step.
 * @param context - The network.
 * @returns Its facts.
 */
const renameFacts = (step: RenameStep, context: ChangeContext): ChangeFacts => {
  const { line } = required(context.index.lineSegmentsAt(step.station)[0], 'a line at a station renamed');
  return { ...PLAIN, subject: { kind: 'renamed', station: step.station }, alsoOn: [], line, stations: [step.station] };
};

/**
 * Lines drawn as their own, no longer as another: in the data's words.
 *
 * @param step - The step.
 * @returns Its facts.
 */
const identityFacts = (step: IdentityStep): ChangeFacts => ({
  ...PLAIN,
  subject: { kind: 'words', text: step.text },
  alsoOn: [],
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
 * A change's facts, without its line's names and colour.
 *
 * @param step - The change.
 * @param context - The network.
 * @returns Its facts.
 */
const changeFactsOf = (step: Step, context: ChangeContext): ChangeFacts => {
  switch (step.kind) {
    case 'open':
    case 'resume': {
      return openFacts(step, context);
    }
    case 'close':
    case 'suspend': {
      return closeFacts(step, context);
    }
    case 'rename': {
      return renameFacts(step, context);
    }
    case 'identity': {
      return identityFacts(step);
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend': {
      return stationFacts(step, context);
    }
  }
};

/**
 * A change in facts: what it did, to what, on which date, and what else is so of it (an extension, a
 * spell's end, since when, the other lines); on its line, by name, by its code where it has one, and in
 * its colour.
 *
 * @param step - The change.
 * @param context - The network.
 * @returns Its facts; a planned change has no date.
 */
export const changeOf = (step: Step, context: ChangeContext): StepInfo => {
  const facts = changeFactsOf(step, context);
  return {
    kind: step.kind,
    time: step.planned ? null : step.time,
    ...facts,
    color: context.index.colorOf(facts.line),
    lineNames: lineNamesOf(context.index.lineOf(facts.line)),
    badge: badgeOf(context.index.lineOf(facts.line).name),
  };
};

/**
 * What a change does to each station it is about, for its card on the map: a station closing on lines
 * running through it, for good or for a spell, or back; a station renamed, with where the name it had is
 * read. A station opening, on a new stretch or on lines already running, has none: its name is new on
 * the map; nor has a change to a stretch, or to lines' colours, which is its line's.
 *
 * @param step - The change.
 * @returns Its stations' changes, in the order it has them.
 */
export const stationChangesOf = (step: Step): StationChange[] => {
  switch (step.kind) {
    case 'stationClose': {
      return [{ kind: step.kind, station: step.station }];
    }
    case 'stationSuspend': {
      return [{ kind: step.kind, station: step.station, time: step.time, until: datedOrNull(step.until), brief: step.brief }];
    }
    case 'stationResume': {
      return [{ kind: step.kind, station: step.station, time: step.planned ? null : step.time, since: step.since }];
    }
    case 'rename': {
      return [{ kind: step.kind, station: step.station, formerAt: { cursor: step.index, time: step.time } }];
    }
    case 'infill':
    case 'open':
    case 'resume':
    case 'close':
    case 'suspend':
    case 'identity': {
      return [];
    }
  }
};
