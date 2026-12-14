import { entriesOf, keysOf, pushTo } from '@raillineage/core/collection.utils';
import { toTimestamp } from '@raillineage/core/date.utils';
import { required } from '@raillineage/core/required.utils';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import { collectDays, markLinesAfterClosure } from './days.utils.ts';
import type { LineSegment, Step } from './engine.types';
import { Growths } from './growth.service.ts';
import type { NetworkIndex } from './index.service';
import { StationStops } from './stops.service.ts';
import type { AliasEnd, DayChanges, LineIdentity, StepDraft } from './timeline.types';
import { byStation, connectedStretches, forkedParts, markBriefSpells, suspendedSince, suspendedUntil } from './timeline.utils.ts';

/**
 * The network's history as an ordered list of steps.
 *
 * A **cursor** is a position in that list: cursor `k` means steps `0..k-1` have happened. Explore
 * mode sits on a cursor; playback moves it one step at a time, animating `steps[cursor]`.
 *
 * On one date the order is: identity changes, then openings (line by line, one connected stretch per step, a stretch that forks
 * a step per branch), and track back after a spell suspended, then stations opening on existing track, for the first time and
 * again after a spell, then stations closing on it, for good and for a spell, then closures, for good and for a spell, then the
 * day's renames, a step each, in the order the network lists their stations (the steps of `Timeline`'s constructor). A spell is two steps: its suspension, knowing when
 * it comes back, and its return, knowing since when, played wherever their dates fall among the rest; brief when its return is
 * the very next step (`markBriefSpells`).
 *
 * A plan built on the network follows every dated step, undated, line by line: each line's new track
 * as one, whatever sections the plan gives it, so a line grows from an end, never from the middle
 * one way and back for the other; a step per connected stretch and branch, as a day's; then its
 * stations opening on existing track. Its steps are `planned`, at time `Infinity`.
 */
export class Timeline {
  /** Every step, in the order they play. */
  public readonly steps: Step[] = [];
  /** How many steps are dated: the planned ones follow them. */
  public readonly datedCount: number;
  /** How each opening grows and each closure retracts. */
  public readonly growths: Growths;
  /** The network this timeline describes. */
  private readonly index: NetworkIndex;
  /** The step at which each line segment opens. */
  private readonly openStep = new Map<LineSegment, number>();
  /** The step at which each line segment closes, if it does. */
  private readonly closeStep = new Map<LineSegment, number>();
  /** When each line calls at each station, where it does not simply call while it runs there. */
  private readonly stops = new StationStops();
  /** Per line, the steps at which it stops being drawn as each of its aliases, in order. */
  private readonly aliasEnds = new Map<LineId, AliasEnd[]>();

  public constructor(index: NetworkIndex) {
    this.index = index;
    const days = collectDays(index, this.stops);
    for (const [time, day] of [...days].toSorted(([first], [second]) => first - second)) {
      this.addIdentitySteps(time, day.identities);
      this.addOpenSteps(time, day.opens);
      this.addInfillSteps(time, day.infills);
      this.addStationResumeSteps(time, day.stationResumes);
      // A station closes on its line while the line runs there: before the day's track closes under it.
      this.addStationCloseSteps(time, day.stationCloses);
      this.addStationSuspendSteps(time, day.stationSuspends);
      this.addCloseSteps(time, day.closes);
      for (const rename of day.renames) this.addStep({ kind: 'rename', time, ...rename });
    }
    this.datedCount = this.steps.length;
    markBriefSpells(this.steps);
    this.addPlannedSteps();
    this.indexAliasEnds();
    markLinesAfterClosure(index, this.stops);
    this.growths = new Growths(index, this);
  }

  /** Where the timeline starts, as a timestamp. */
  public get start(): number {
    return toTimestamp(this.index.network.meta.start);
  }

  /** The last dated step's date, or the start without one. */
  public get lastDate(): number {
    return this.steps[this.datedCount - 1]?.time ?? this.start;
  }

  /**
   * How many steps have happened by the end of a day: dated steps only, as planned ones have no day.
   *
   * @param time - A timestamp on that day.
   * @returns The cursor.
   */
  public cursorAt(time: number): number {
    let low = 0;
    let high = this.datedCount;
    while (low < high) {
      const middle = (low + high) >> 1;
      // Within bounds: low <= middle < high <= datedCount <= steps.length.
      if (this.steps[middle]!.time <= time) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  /**
   * Whether a line segment is on the map.
   *
   * @param lineSegment - The line segment.
   * @param cursor - The cursor.
   * @returns True once it has opened and while it has not closed.
   */
  public isOpen(lineSegment: LineSegment, cursor: number): boolean {
    return (this.openStep.get(lineSegment) ?? Infinity) < cursor && (this.closeStep.get(lineSegment) ?? Infinity) >= cursor;
  }

  /**
   * Whether a line segment has closed.
   *
   * @param lineSegment - The line segment.
   * @param cursor - The cursor.
   * @returns True once its closing step has played.
   */
  public hasClosed(lineSegment: LineSegment, cursor: number): boolean {
    return (this.closeStep.get(lineSegment) ?? Infinity) < cursor;
  }

  /**
   * Whether a line calls at a station on its track: not before the station opens on it (infill), nor
   * after it stops calling there, nor through a spell closed. While a closing step plays, the line
   * still calls, so it can fade; while a reopening plays, not yet, so it can appear.
   *
   * @param station - The station id.
   * @param line - The line id.
   * @param cursor - The cursor.
   * @returns True if the station is a stop on the line.
   */
  public servesStation(station: StationId, line: LineId, cursor: number): boolean {
    return this.stops.serves(station, line, cursor);
  }

  /**
   * The spell a line skips a station for at a cursor (`suspended`): from once its closing has played till its reopening plays.
   *
   * @param station - The station id.
   * @param line - The line id.
   * @param cursor - The cursor.
   * @returns Its first day without calls, and the day they are back (`Infinity` while unknown); `null` outside one.
   */
  public stationSpellAt(station: StationId, line: LineId, cursor: number): { since: number; until: number } | null {
    const spell = this.stops.spellAt(station, line, cursor);
    return spell ? { since: required(this.steps[spell.closes], 'the step a spell closes at').time, until: this.steps[spell.reopens]?.time ?? Infinity } : null;
  }

  /**
   * Whether a line calls at a station now: it runs there, its track there open, and the station is a
   * stop on it. The one rule of a line calling: everything that asks it, asks here.
   *
   * @param lineSegment - The line on a segment ending at the station.
   * @param station - The station id.
   * @param cursor - The cursor.
   * @returns True if the line calls there, by that segment.
   */
  public callsAt(lineSegment: LineSegment, station: StationId, cursor: number): boolean {
    return this.isOpen(lineSegment, cursor) && this.servesStation(station, lineSegment.line, cursor);
  }

  /**
   * The lines calling at a station at a cursor, as the map draws them.
   *
   * @param station - The station id.
   * @param cursor - The cursor.
   * @returns Each line once, in side-by-side order.
   */
  public linesCallingAt(station: StationId, cursor: number): LineId[] {
    const calling = this.index.lineSegmentsAt(station).filter(lineSegment => this.callsAt(lineSegment, station, cursor));
    return [...new Set(calling.map(lineSegment => this.drawnAs(lineSegment.line, cursor)))].toSorted(this.index.compareLines);
  }

  /**
   * Whether a line ever called at a station on its track: not if the station opened after the line
   * had left (`infill` later than the line's last day there), nor where the line passes (`passes`).
   *
   * @param station - The station id.
   * @param line - The line id.
   * @returns True if the station was a stop on the line at some point.
   */
  public everServes(station: StationId, line: LineId): boolean {
    return this.stops.ever(station, line);
  }

  /**
   * What a line is drawn as. While the identity step at the cursor plays (`transitioning`), the line
   * already counts as its new self, with `previousId` set for the colour blend.
   *
   * @param line - The line id.
   * @param cursor - The cursor.
   * @param transitioning - The identity step at the cursor is playing.
   * @returns The line's identity.
   */
  public identityOf(line: LineId, cursor: number, transitioning = false): LineIdentity {
    const ends = this.aliasEnds.get(line) ?? [];
    for (const [position, end] of ends.entries()) {
      if (end.step > cursor || (end.step === cursor && !transitioning)) return { id: end.as };
      if (end.step === cursor) return { id: ends[position + 1]?.as ?? line, previousId: end.as };
    }
    return { id: line };
  }

  /**
   * The line the map draws a line as at a cursor (`LineAlias`): what every answer about that moment
   * calls it.
   *
   * @param line - The line id.
   * @param cursor - The cursor.
   * @returns Its own id, or the alias's.
   */
  public drawnAs(line: LineId, cursor: number): LineId {
    return this.identityOf(line, cursor).id;
  }

  /**
   * The lines the map draws as one line at a cursor: itself, and those drawn as it then.
   *
   * @param line - The id of the line as drawn.
   * @param cursor - The cursor.
   * @returns Their ids, in the network's order.
   */
  public linesDrawnAs(line: LineId, cursor: number): LineId[] {
    return keysOf(this.index.network.lines).filter(other => this.drawnAs(other, cursor) === line);
  }

  /**
   * The stations on the map at a cursor: the ones a new stretch grows out of.
   *
   * @param cursor - The cursor.
   * @param leaving - Line segments to leave out: a closure's own, for the network that stays.
   * @returns Their ids.
   */
  public stationsOnMap(cursor: number, leaving = new Set<LineSegment>()): Set<StationId> {
    return this.stationsOf(cursor, lineSegment => !leaving.has(lineSegment));
  }

  /**
   * The stations on the map on one line, as drawn on a date: an opening of it grows out of them first.
   *
   * @param line - The id of the line as drawn.
   * @param time - The date, which says what each line is drawn as.
   * @param cursor - The cursor.
   * @param leaving - Line segments to leave out: a closure's own.
   * @returns Their ids.
   */
  public stationsOnLine(line: LineId, time: number, cursor: number, leaving = new Set<LineSegment>()): Set<StationId> {
    return this.stationsOf(cursor, lineSegment => !leaving.has(lineSegment) && this.identityOn(lineSegment.line, time) === line);
  }

  /**
   * The ends of the line segments open at a cursor that a filter keeps.
   *
   * @param cursor - The cursor.
   * @param keeps - Whether a line segment counts.
   * @returns The stations' ids.
   */
  private stationsOf(cursor: number, keeps: (lineSegment: LineSegment) => boolean): Set<StationId> {
    const stations = new Set<StationId>();
    for (const lineSegment of this.index.lineSegments) {
      if (!keeps(lineSegment) || !this.isOpen(lineSegment, cursor)) continue;
      stations.add(lineSegment.segment.stationA);
      stations.add(lineSegment.segment.stationB);
    }
    return stations;
  }

  /**
   * What a line is drawn as on a date: used to group a day's openings, after that day's identity steps;
   * on the day it goes out as an alias ends (a gap), still that alias, as it goes.
   *
   * @param line - The line id.
   * @param time - The date's timestamp.
   * @returns The id of the line it is drawn as.
   */
  private identityOn(line: LineId, time: number): LineId {
    for (const alias of this.index.lineOf(line).aliases ?? []) {
      const until = toTimestamp(alias.until);
      if (time < until || (time === until && this.index.goesOutAt(line, time))) return alias.as;
    }
    return line;
  }

  /**
   * Appends a step, numbering it.
   *
   * @param draft - The step without its index.
   * @returns The step's index.
   */
  private addStep(draft: StepDraft): number {
    const index = this.steps.length;
    this.steps.push({ ...draft, index, planned: draft.time === Infinity });
    return index;
  }

  /**
   * Each plan line's steps, in the plan's order, its sections (which come together) as one: its new
   * track, grown as a day's openings grow; then its stations on existing track.
   */
  private addPlannedSteps(): void {
    const bySection = new Map<number, LineSegment[]>();
    for (const lineSegment of this.index.lineSegments) if (lineSegment.section !== null) pushTo(bySection, lineSegment.section, lineSegment);
    const lines: { line: LineId; positions: number[] }[] = [];
    for (const [position, section] of this.index.sections.entries()) {
      const last = lines.at(-1);
      if (last?.line === section.line) last.positions.push(position);
      else lines.push({ line: section.line, positions: [position] });
    }
    for (const { line, positions } of lines) {
      this.addOpenSteps(
        Infinity,
        positions.flatMap(position => bySection.get(position) ?? []),
      );
      this.addInfillSteps(
        Infinity,
        positions.flatMap(position => required(this.index.sections[position], `section ${position}`).infills.map(station => ({ station, line }))),
      );
    }
  }

  /**
   * One step per identity text: several lines splitting from one together is one step, not several.
   *
   * @param time - The date.
   * @param identities - That day's identity changes.
   */
  private addIdentitySteps(time: number, identities: DayChanges['identities']): void {
    const byText = new Map<string, LineId[]>();
    for (const { line, text } of identities) pushTo(byText, text, line);
    for (const [text, lines] of byText) this.addStep({ kind: 'identity', time, lines, text });
  }

  /**
   * One step per line and connected stretch, and per branch where it forks: each grows as one front.
   * Lines drawn as the same line (aliases) open together. Track new to the line opens; track back after
   * a spell suspended returns, a stretch of its own, after the day's openings.
   *
   * @param time - The date.
   * @param opens - That day's openings.
   */
  private addOpenSteps(time: number, opens: LineSegment[]): void {
    for (const returning of [false, true]) {
      const byLine = this.byLineOn(time, opens, lineSegment => (lineSegment.previous !== null) === returning);
      for (const [line, lineSegments] of [...byLine].toSorted(([first], [second]) => this.index.compareLines(first, second)))
        this.addStretchOpenSteps(time, line, lineSegments, returning);
    }
  }

  /**
   * A day's line segments that a test keeps, by the line each is drawn as that day.
   *
   * @param time - The date.
   * @param lineSegments - That day's line segments opening, or closing.
   * @param keeps - Whether one counts.
   * @returns Line id to its line segments.
   */
  private byLineOn(time: number, lineSegments: LineSegment[], keeps: (lineSegment: LineSegment) => boolean): Map<LineId, LineSegment[]> {
    const byLine = new Map<LineId, LineSegment[]>();
    for (const lineSegment of lineSegments) if (keeps(lineSegment)) pushTo(byLine, this.identityOn(lineSegment.line, time), lineSegment);
    return byLine;
  }

  /**
   * One line's openings, or returns, on a day: a step per connected stretch, and per branch where it forks.
   *
   * @param time - The date.
   * @param line - The line they open on, as drawn.
   * @param lineSegments - Its line segments opening.
   * @param returning - They come back after a spell suspended.
   */
  private addStretchOpenSteps(time: number, line: LineId, lineSegments: LineSegment[], returning: boolean): void {
    const coordOf = (station: StationId) => this.index.coordOf(station);
    for (const stretch of connectedStretches(lineSegments, coordOf, this.index.centre)) {
      const onMap = this.stationsOnMap(this.steps.length);
      for (const part of forkedParts(stretch, onMap, coordOf, this.index.centre, this.stationsOnLine(line, time, this.steps.length))) {
        const segments = [...new Set(part.map(item => item.segment))];
        const step = this.addStep(
          returning
            ? { kind: 'resume', time, line, lineSegments: part, segments, since: suspendedSince(part), brief: false }
            : { kind: 'open', time, line, lineSegments: part, segments },
        );
        for (const lineSegment of part) this.openStep.set(lineSegment, step);
      }
    }
  }

  /**
   * One step per line and connected stretch closing that day, and per branch where it forks: each
   * retracts as one front, as an opening grows, its branches back to the fork before the way they leave.
   * Track closing for good closes; track to come back is suspended, a stretch of its own, after them.
   *
   * @param time - The date.
   * @param closes - That day's closures.
   */
  private addCloseSteps(time: number, closes: LineSegment[]): void {
    for (const suspended of [false, true]) {
      const byLine = this.byLineOn(time, closes, lineSegment => (lineSegment.next !== null) === suspended);
      for (const [line, lineSegments] of byLine) this.addStretchCloseSteps(time, line, lineSegments, suspended);
    }
  }

  /**
   * One line's closures, or suspensions, on a day: a step per connected stretch, and per branch where it forks.
   *
   * @param time - The date.
   * @param line - The line they close on, as drawn.
   * @param lineSegments - Its line segments closing.
   * @param suspended - They come back after a spell.
   */
  private addStretchCloseSteps(time: number, line: LineId, lineSegments: LineSegment[], suspended: boolean): void {
    const coordOf = (station: StationId) => this.index.coordOf(station);
    for (const stretch of connectedStretches(lineSegments, coordOf, this.index.centre)) {
      const closing = new Set(stretch);
      const staying = this.stationsOnMap(this.steps.length, closing);
      // Split as the stretch would open from the network that stays, played backwards: its last branch first.
      const stayingOnLine = this.stationsOnLine(line, time, this.steps.length, closing);
      for (const part of forkedParts(stretch, staying, coordOf, this.index.centre, stayingOnLine).toReversed()) {
        const closed = { time, line, lineSegments: part };
        const step = this.addStep(suspended ? { ...closed, kind: 'suspend', until: suspendedUntil(part), brief: false } : { ...closed, kind: 'close' });
        for (const lineSegment of part) this.closeStep.set(lineSegment, step);
      }
    }
  }

  /**
   * One step per station opening on existing track for the first time, covering all its lines.
   *
   * @param time - The date.
   * @param infills - That day's infill openings.
   */
  private addInfillSteps(time: number, infills: DayChanges['infills']): void {
    for (const [station, changes] of byStation(infills)) {
      const lines = changes.map(change => change.line);
      const step = this.addStep({ kind: 'infill', time, station, lines });
      for (const line of lines) this.stops.stopOf(station, line).opens = step;
    }
  }

  /**
   * One step per station opening again on existing track after a spell closed, covering all its lines:
   * each line's spell, the last closed, in date order, ends with it.
   *
   * @param time - The date.
   * @param resumes - That day's station reopenings.
   */
  private addStationResumeSteps(time: number, resumes: DayChanges['stationResumes']): void {
    for (const [station, changes] of byStation(resumes)) {
      const lines = changes.map(change => change.line);
      const since = Math.min(...changes.map(change => change.since));
      const step = this.addStep({ kind: 'stationResume', time, station, lines, since, brief: false });
      for (const line of lines) required(this.stops.stopOf(station, line).spells.at(-1), `${station}'s spell closed on ${line}`).reopens = step;
    }
  }

  /**
   * One step per station that lines stop calling at for good, covering all those lines.
   *
   * @param time - The date.
   * @param closes - That day's station closures.
   */
  private addStationCloseSteps(time: number, closes: DayChanges['stationCloses']): void {
    for (const [station, changes] of byStation(closes)) {
      const lines = changes.map(change => change.line);
      const step = this.addStep({ kind: 'stationClose', time, station, lines });
      for (const line of lines) this.stops.stopOf(station, line).closes = step;
    }
  }

  /**
   * One step per station that lines stop calling at for a spell, covering all those lines: each line's
   * spell starts with it, its end known once its reopening is made.
   *
   * @param time - The date.
   * @param suspends - That day's station suspensions.
   */
  private addStationSuspendSteps(time: number, suspends: DayChanges['stationSuspends']): void {
    for (const [station, changes] of byStation(suspends)) {
      const lines = changes.map(change => change.line);
      const until = Math.max(...changes.map(change => change.until));
      const step = this.addStep({ kind: 'stationSuspend', time, station, lines, until, brief: false });
      for (const line of lines) this.stops.stopOf(station, line).spells.push({ closes: step, reopens: Infinity });
    }
  }

  /**
   * Finds, for each line with aliases, the identity step that ends each alias; for one ending as the
   * line goes out (a gap), the first step after that day's, the line drawn as its alias until it is out.
   */
  private indexAliasEnds(): void {
    for (const [line, info] of entriesOf(this.index.network.lines)) {
      const ends = (info.aliases ?? []).map(alias => {
        const time = toTimestamp(alias.until);
        if (!this.index.goesOutAt(line, time))
          return { as: alias.as, step: this.steps.findIndex(step => step.kind === 'identity' && step.time === time && step.lines.includes(line)) };
        const after = this.steps.findIndex(step => step.time > time);
        return { as: alias.as, step: after === -1 ? this.steps.length : after };
      });
      if (ends.length > 0) this.aliasEnds.set(line, ends);
    }
  }
}
