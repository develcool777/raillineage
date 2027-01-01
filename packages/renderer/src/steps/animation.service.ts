import { stationChangesOf } from '@raillineage/engine/engine.changes';
import type { Growth, LineSegment, SegmentPlan, StationCloseStep, StationSuspendStep, Step } from '@raillineage/engine/engine.types';
import type { StationChange } from '@raillineage/engine/facts.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { sliceAlong } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { lineFeature, pointFeature } from '../layers/snapshot.utils';
import { offsetFor, resolveLine } from '../layers/style.utils';
import { easeInOut } from '../support/drawing.utils';
import type { Padding } from '../transitMap.types';
import {
  BRIEF_SPELL_HOLD_SECONDS,
  CHANGE_PLAYS,
  GROWTH_PACE,
  MIN_DRAW_SECONDS,
  PAUSE_MARKS_FADE,
  STATION_CARD_ROOM,
  UNTOUCHED_BASE,
} from './animation.constants';
import type { BaseNetwork, Phase, StepContext, StepDrawing, StepFrame, Stretch } from './animation.types';
import { arrivalSeconds, chaseAlong, chaseKmAt, frontKmAt, growthSeconds, stretchOf } from './animation.utils';

/**
 * The growth a stretch's step draws along: an opening's or a return's, as it grows; a closure's or a
 * suspension's, as it retracts.
 *
 * @param step - The step.
 * @param context - The network as the step starts.
 * @returns Its growth, its line segments, and whether it retracts; `null` for a step of no stretch.
 */
const stretchGrowthOf = (step: Step, context: StepContext): { growth: Growth; lineSegments: LineSegment[]; retracts: boolean } | null => {
  switch (step.kind) {
    case 'open':
    case 'resume': {
      return { growth: context.timeline.growths.growthOf(step), lineSegments: step.lineSegments, retracts: false };
    }
    case 'close':
    case 'suspend': {
      return { growth: context.timeline.growths.retreatOf(step), lineSegments: step.lineSegments, retracts: true };
    }
    case 'infill':
    case 'stationResume':
    case 'stationClose':
    case 'stationSuspend':
    case 'rename':
    case 'identity': {
      return null;
    }
  }
};

/**
 * How a step plays, whatever its kind: how long it takes, what the camera frames, what it asks of the
 * network under it at each phase, and what it draws each frame. A stretch opening grows along its track
 * as a train runs, linking its interchanges as it gets there; a stretch closing retracts the same way,
 * back to the network that stays; a stretch suspended for a spell drains to its faded colour in one
 * sweep, its marks showing as it holds, and lights up along it again as it comes back; a station appears, fades, or pulses under a new name;
 * lines blend into their own colours. How each kind plays is `CHANGE_PLAYS`'s, a stretch opening or
 * closing for good taking its length's and stations' time.
 */
export class StepAnimation {
  /** The step being played. */
  public readonly step: Step;
  /** Seconds at 1× for the change to animate. */
  public readonly drawSeconds: number;
  /** Seconds at 1× what changed stays marked afterwards. */
  public readonly holdSeconds: number;
  /** The stretch an opening grows or a closure retracts, for good or for a spell: `null` for any other kind. */
  public readonly stretch: Stretch | null;
  /** Whether it runs as a train does, so a camera can ride along it (`CHANGE_PLAYS`). */
  public readonly ridden: boolean;
  /** What it does to each station it is about (`stationChangesOf`): each written on a card at its station. */
  public readonly changes: readonly StationChange[];
  /** Room the camera keeps beside what it frames, pixels, for what the step writes there: its stations' cards. */
  public readonly cameraRoom: Partial<Padding>;
  /** The network as it stood when the step started. */
  private readonly context: StepContext;
  /** The track a stretch opens or closes: one set for the whole step, so a frame sees the same answer. */
  private readonly track: ReadonlySet<LineSegment>;
  /** Whether that track is a plan's, drawn dashed: not where a plan only brings back track built before. */
  private readonly tracksPlan: boolean;

  public constructor(step: Step, context: StepContext) {
    this.step = step;
    this.context = context;
    const drawn = stretchGrowthOf(step, context);
    this.stretch = drawn && stretchOf(drawn.growth, drawn.lineSegments, drawn.retracts);
    this.track = new Set(drawn?.lineSegments);
    this.tracksPlan = [...this.track].some(lineSegment => lineSegment.section !== null);
    const play = CHANGE_PLAYS[step.kind];
    this.ridden = play.ridden;
    this.changes = stationChangesOf(step);
    this.cameraRoom = this.changes.length > 0 ? STATION_CARD_ROOM : {};
    // A day's renames are read one name after another.
    // A spell whose return comes next is held only for its caption to be read: the return follows.
    const brief = (step.kind === 'suspend' || step.kind === 'stationSuspend') && step.brief;
    this.holdSeconds = brief ? BRIEF_SPELL_HOLD_SECONDS : play.holdSeconds;
    this.drawSeconds = play.ridden
      ? Math.max(MIN_DRAW_SECONDS, growthSeconds(this.stretch?.stops ?? [], drawn?.growth.totalKm ?? 0, GROWTH_PACE[context.view]))
      : play.drawSeconds;
  }

  /**
   * What the step asks of the network under it at a phase. An opening, or a return, has what is on the
   * map make room from the start, so the track is ready for it before it draws in. A closure, or a
   * suspension, takes its stretch from the network only as it starts retracting it: while the camera
   * gets there the stretch stands whole. A spell's marks on its stretch are the step's, from when it
   * starts retracting, or, back, from the start.
   * Lines blend as the step draws, and stay blended while it is held.
   *
   * @param phase - The phase it is in.
   * @param progress - How far through its drawing time it is, linear: 0 before it draws, 1 once drawn.
   * @returns The network under it.
   */
  public baseAt(phase: Phase, progress: number): BaseNetwork {
    switch (this.step.kind) {
      case 'open': {
        return { ...UNTOUCHED_BASE, makesRoom: this.track };
      }
      case 'resume': {
        return { ...UNTOUCHED_BASE, makesRoom: this.track, pausing: this.track };
      }
      case 'close': {
        return phase === 'pre' ? UNTOUCHED_BASE : { ...UNTOUCHED_BASE, leavesOut: this.track };
      }
      case 'suspend': {
        return phase === 'pre' ? UNTOUCHED_BASE : { ...UNTOUCHED_BASE, leavesOut: this.track, pausing: this.track };
      }
      case 'identity': {
        return phase === 'pre' ? UNTOUCHED_BASE : { ...UNTOUCHED_BASE, blend: easeInOut(progress) };
      }
      case 'infill':
      case 'stationResume':
      case 'stationClose':
      case 'stationSuspend':
      case 'rename': {
        // A station's change: the track stays as it is.
        return UNTOUCHED_BASE;
      }
    }
  }

  /**
   * The points the camera should frame: the track opening, closing or away for a spell, the same
   * stretch as it goes and as it comes back, so the camera stays put from a spell to its return; the
   * station; every station renamed that day; or every segment of the lines changing colour that is on
   * the map.
   *
   * @returns Points around the change.
   */
  public cameraPoints(): LngLat[] {
    const { step } = this;
    const { index } = this.context;
    switch (step.kind) {
      case 'open': {
        return step.segments.flatMap(segment => segment.coordinates);
      }
      case 'close':
      case 'suspend':
      case 'resume': {
        return step.lineSegments.flatMap(lineSegment => lineSegment.segment.coordinates);
      }
      case 'identity': {
        // What changes colour is what is on the map: not track the line has yet to open, or has left.
        return this.openTrackOf(line => step.lines.includes(line));
      }
      case 'infill':
      case 'stationResume':
      case 'stationClose':
      case 'stationSuspend':
      case 'rename': {
        return [index.coordOf(step.station)];
      }
    }
  }

  /**
   * The track on the map as the step starts of the lines it asks for.
   *
   * @param belongs - Whether a line's track is wanted.
   * @returns Its points.
   */
  private openTrackOf(belongs: (line: LineId) => boolean): LngLat[] {
    const { index, timeline } = this.context;
    return index.lineSegments
      .filter(lineSegment => belongs(lineSegment.line) && timeline.isOpen(lineSegment, this.step.index))
      .flatMap(lineSegment => lineSegment.segment.coordinates);
  }

  /**
   * Where the change starts on the map, for a camera that follows it as it is drawn: where a stretch
   * starts growing, or its far end, where a closed one starts retracting; else the first point it frames.
   *
   * @returns The point, or `null` for a change with none.
   */
  public startPoint(): LngLat | null {
    if (!this.stretch) return this.cameraPoints()[0] ?? null;
    const { path, retracts } = this.stretch;
    const plan = retracts ? path.at(-1) : path[0];
    if (!plan) return null;
    const track = plan.fromStationA ? plan.segment.coordinates : plan.segment.reversedCoordinates;
    return (retracts ? track.at(-1) : track[0]) ?? null;
  }

  /**
   * Where a camera following a stretch as it is drawn ends: where it has grown to, or, a closed one,
   * retracted to (`startPoint` the other way).
   *
   * @returns The point, or `null` for a change with no stretch.
   */
  public endPoint(): LngLat | null {
    if (!this.stretch) return null;
    const { path, retracts } = this.stretch;
    const plan = retracts ? path[0] : path.at(-1);
    if (!plan) return null;
    const track = plan.fromStationA ? plan.segment.coordinates : plan.segment.reversedCoordinates;
    return (retracts ? track[0] : track.at(-1)) ?? null;
  }

  /**
   * Adds this frame of the step to the drawing: the change, and a card at each station it is about
   * that is on the map, saying what it does.
   *
   * @param frame - The frame.
   * @param drawing - What the step adds to the map; filled in place.
   */
  public draw(frame: StepFrame, drawing: StepDrawing): void {
    this.drawChange(frame, drawing);
    drawing.marks = this.marksAt(frame);
    for (const change of this.changes)
      if (frame.snapshot.stations.has(change.station) || drawing.reached.has(change.station)) drawing.changed.set(change.station, change);
  }

  /**
   * How strongly the marks of the spell the step starts or ends show: a suspension's come once its
   * colour has drained, as it holds; a return's go as it starts lighting up. Any other step's track has none.
   *
   * @param frame - The frame.
   * @returns 0..1.
   */
  private marksAt(frame: StepFrame): number {
    if (this.step.kind === 'suspend') return easeInOut(clamp(frame.holdProgress / PAUSE_MARKS_FADE, 0, 1));
    if (this.step.kind === 'resume') return 1 - easeInOut(clamp(frame.progress / PAUSE_MARKS_FADE, 0, 1));
    return 1;
  }

  /**
   * Draws the change itself, as its kind does.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawChange(frame: StepFrame, drawing: StepDrawing): void {
    const { step } = this;
    switch (step.kind) {
      case 'open':
      case 'resume': {
        this.drawOpening(frame, drawing);
        return;
      }
      case 'close':
      case 'suspend': {
        this.drawClosing(frame, drawing);
        return;
      }
      case 'infill':
      case 'stationResume': {
        // Its lines call there once this step has played: asked of the network as it stands after it.
        const after = { ...frame, state: { ...frame.state, cursor: step.index + 1 } };
        for (const line of step.lines) this.reach(after, drawing, step.station, line);
        if (drawing.reached.has(step.station)) drawing.highlighted.add(step.station);
        return;
      }
      case 'stationClose':
      case 'stationSuspend': {
        this.drawStationClosing(step, frame, drawing);
        return;
      }
      case 'rename': {
        // It pulses as it takes its name on the step's date; its label says the one it had, struck through.
        if (frame.snapshot.stations.has(step.station)) drawing.highlighted.add(step.station);
        return;
      }
      case 'identity': {
        // Nothing of its own: the lines blend in the network under it (`baseAt`).
        return;
      }
    }
  }

  /**
   * How far a stretch's front has run from where it starts, km: as a train runs, stopping at each
   * station, for one ridden; else in one sweep, easing in and out, however long the stretch.
   *
   * @param stretch - The stretch.
   * @param seconds - How long it has drawn, at 1×.
   * @returns The distance.
   */
  private frontRunKm(stretch: Stretch, seconds: number): number {
    const { growth, stops } = stretch;
    if (this.ridden) return frontKmAt(seconds, stops, growth.totalKm, GROWTH_PACE[this.context.view]);
    return growth.totalKm * easeInOut(clamp(seconds / this.drawSeconds, 0, 1));
  }

  /**
   * An opening, or a return: each segment drawn up to the growth front, a glowing head where it is
   * still growing, the stations the front has passed marked, each linked to the stations it changes to
   * as it gets there, and, ridden, where a camera following it looks from, gliding past the stations
   * the front stops at.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawOpening(frame: StepFrame, drawing: StepDrawing): void {
    const { stretch } = this;
    if (!stretch) return;
    const { growth, path, linesByStation } = stretch;
    const elapsed = frame.progress * this.drawSeconds;
    const frontAt = (seconds: number) => this.frontRunKm(stretch, seconds);
    const frontKm = frontAt(elapsed);
    for (const plan of growth.plans) this.drawSegment(frame, drawing, plan, frontKm);
    if (this.ridden && path.length > 0) drawing.chase = chaseAlong(path, chaseKmAt(elapsed, this.drawSeconds, frontAt));
    for (const reached of growth.reach) {
      if (reached.km > frontKm + 1e-9) break;
      for (const line of linesByStation.get(reached.station) ?? []) this.reach(frame, drawing, reached.station, line);
      if (reached.isNew && drawing.reached.has(reached.station)) drawing.highlighted.add(reached.station);
    }
    this.linkTransfers(frame, drawing);
  }

  /**
   * Draws one segment of a stretch as far as the front has got along it: grown so far, or what a
   * retreat has left. New track stands out; closing track does not.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   * @param plan - The segment's plan.
   * @param frontKm - How far the growth front has travelled.
   */
  private drawSegment(frame: StepFrame, drawing: StepDrawing, plan: SegmentPlan, frontKm: number): void {
    const { segment } = plan;
    const lines = this.stretch?.linesBySegment.get(segment.index) ?? [];
    const drawnKm = Math.min(segment.lengthKm, frontKm - plan.startKm);
    if (lines.length === 0 || drawnKm <= 0) return;
    const coordinates = plan.fromStationA
      ? sliceAlong(segment.coordinates, segment.distances, drawnKm)
      : sliceAlong(segment.reversedCoordinates, segment.reversedDistances, drawnKm);
    const resolved = new Map(lines.map(line => resolveLine(frame.state, line)).map(line => [line.id, line.color]));
    // Offsets are relative to the direction the points run, so a segment drawn B→A flips its side.
    const direction = plan.fromStationA ? 1 : -1;
    if (!this.stretch?.retracts) drawing.highlight = 1 - frame.holdProgress;
    const into = drawnKm < segment.lengthKm ? drawing.growing : drawing.lines;
    for (const [lineId, color] of resolved)
      into.features.push(lineFeature(coordinates, color, offsetFor(frame.snapshot.sideBySide, segment, lineId) * direction, 1, '', this.tracksPlan));
    const tip = coordinates.at(-1);
    const tipColor = [...resolved.values()][0];
    if (drawnKm < segment.lengthKm && tip && tipColor) drawing.heads.features.push(pointFeature(tip, { color: tipColor }));
  }

  /**
   * Links each station an opening has reached to the stations it changes to, on the map or reached
   * too, where the map had no link yet: the interchange shows as the front gets there, not once the
   * whole stretch has drawn.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private linkTransfers(frame: StepFrame, drawing: StepDrawing): void {
    const { index } = this.context;
    const onMap = (station: StationId) => frame.snapshot.stations.has(station) || drawing.reached.has(station);
    for (const station of drawing.reached.keys()) {
      for (const other of index.transfersAt(station)) {
        const known = frame.snapshot.linked.has(station) && frame.snapshot.linked.has(other);
        // Each pair once: from the first of the two, or from the one reached if only it is.
        if (known || !onMap(other) || (drawing.reached.has(other) && other < station)) continue;
        drawing.links.features.push(lineFeature([index.coordOf(station), index.coordOf(other)], '', 0));
        drawing.linked.add(station).add(other);
      }
    }
  }

  /**
   * A stretch closing, or suspended: one front retracting from its far end back to the network that
   * stays, over the grey of track gone for good, or the faded track of what closes for a spell. Ridden, at an opening's pace, a station left with no
   * line fading while the front stops at it, and a camera following it as an opening's does; any other
   * station, and every one of a sweep, fades as the step plays. A suspension's stations stay, going
   * out of service as it plays.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawClosing(frame: StepFrame, drawing: StepDrawing): void {
    const { stretch } = this;
    if (!stretch) return;
    const { growth, stops, path } = stretch;
    const elapsed = frame.progress * this.drawSeconds;
    const frontAt = (seconds: number) => growth.totalKm - this.frontRunKm(stretch, seconds);
    const frontKm = frontAt(elapsed);
    for (const plan of growth.plans) this.drawSegment(frame, drawing, plan, frontKm);
    const { closingOnly } = frame.snapshot;
    if (this.ridden) {
      const pace = GROWTH_PACE[this.context.view];
      if (path.length > 0) drawing.chase = chaseAlong(path, chaseKmAt(elapsed, this.drawSeconds, frontAt), true);
      // The stations it takes off the map, in the order the front gets to them: the stops, each with its time.
      const leaving = growth.reach.filter(reached => reached.isNew).toReversed();
      const arrivals = arrivalSeconds(stops, growth.totalKm, pace);
      for (const [order, reached] of leaving.entries()) {
        const arrived = arrivals[order];
        if (arrived !== undefined && closingOnly.has(reached.station))
          drawing.fading.set(reached.station, 1 - clamp((elapsed - arrived) / pace.stationSeconds, 0, 1));
      }
    }
    this.leaveStations(closingOnly, frame.progress, drawing);
  }

  /**
   * The stations a stretch takes off the map, those the front has not timed already, as the step plays:
   * closed for good, fading; suspended, going out of service, hollow, for the line to come back to.
   *
   * @param closingOnly - The stations it leaves with no line.
   * @param progress - How far through its drawing time it is.
   * @param drawing - Filled in place.
   */
  private leaveStations(closingOnly: ReadonlySet<StationId>, progress: number, drawing: StepDrawing): void {
    const gone = easeInOut(progress);
    const suspended = this.step.kind === 'suspend';
    for (const station of closingOnly)
      if (!drawing.fading.has(station)) (suspended ? drawing.outOfService : drawing.fading).set(station, suspended ? gone : 1 - gone);
  }

  /**
   * Lines stop calling at a station they still run through, for good or for a spell: the track stays,
   * and the dot fades unless another line still calls there; for a spell, it empties instead.
   *
   * @param step - The step.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawStationClosing(step: StationCloseStep | StationSuspendStep, frame: StepFrame, drawing: StepDrawing): void {
    const { station } = step;
    const { state } = frame;
    // By the lines themselves, not as drawn: a line drawn as a closing one may still call here.
    const staysServed = this.context.index
      .lineSegmentsAt(station)
      .some(
        lineSegment =>
          !step.lines.includes(lineSegment.line) &&
          state.timeline.isOpen(lineSegment, state.cursor) &&
          state.timeline.servesStation(station, lineSegment.line, state.cursor),
      );
    if (!frame.snapshot.stations.has(station) || staysServed) return;
    const gone = easeInOut(frame.progress);
    // For a spell it stays, out of service, for its lines to call at again.
    if (step.kind === 'stationSuspend') drawing.outOfService.set(station, gone);
    else drawing.fading.set(station, 1 - gone);
  }

  /**
   * Marks a station as reached by a line this frame, unless the station has not opened on it yet.
   *
   * @param frame - The frame.
   * @param drawing - The drawing to mark it in.
   * @param station - The station id.
   * @param line - The line reaching it.
   */
  private reach(frame: StepFrame, drawing: StepDrawing, station: StationId, line: LineId): void {
    const { state } = frame;
    if (!state.timeline.servesStation(station, line, state.cursor)) return;
    const resolved = resolveLine(state, line);
    const served = drawing.reached.get(station) ?? new Map<LineId, string>();
    served.set(resolved.id, resolved.color);
    drawing.reached.set(station, served);
  }
}
