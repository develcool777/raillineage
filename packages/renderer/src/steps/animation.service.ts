import type { ChangeOnMap, ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { sliceAlong } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { lineFeature, pointFeature } from '../layers/snapshot.utils';
import { offsetFor } from '../layers/style.utils';
import { easeInOut } from '../support/drawing.utils';
import type { Padding } from '../transitMap.types';
import {
  BRIEF_SPELL_HOLD_SECONDS,
  CHANGE_PLAYS,
  GROWTH_PACE,
  MIN_DRAW_SECONDS,
  PAUSE_MARKS_FADE,
  STATION_CARD_ROOM,
  STEPPING_BASE,
  UNTOUCHED_BASE,
} from './animation.constants';
import type { BaseNetwork, Phase, StepContext, StepDrawing, StepFrame, StretchTrack } from './animation.types';
import { arrivalSeconds, chaseAlong, chaseKmAt, frontKmAt, growthSeconds, stopsAlong, withTrack } from './animation.utils';

/**
 * How a step plays, whatever its kind: how long it takes, what the camera frames, what it asks of the
 * network under it at each phase, and what it draws each frame. A stretch opening grows along its track
 * as a train runs, linking its interchanges as it gets there; a stretch closing retracts the same way,
 * back to the network that stays; a stretch suspended for a spell drains to its faded colour in one
 * sweep, its marks showing as it holds, and lights up along it again as it comes back; a station appears, fades, or pulses under a new name;
 * lines blend into their own colours. What the change does is the facts' (`NetworkFacts.changeOnMap`):
 * this only times it and draws it. How each kind plays is `CHANGE_PLAYS`'s, a stretch opening or
 * closing for good taking its length's and stations' time.
 */
export class StepAnimation {
  /** The change being played, as the map plays it (`NetworkFacts.changeOnMap`). */
  public readonly change: ChangeOnMap;
  /** Seconds at 1× for the change to animate. */
  public readonly drawSeconds: number;
  /** Seconds at 1× what changed stays marked afterwards. */
  public readonly holdSeconds: number;
  /** Whether it runs as a train does, so a camera can ride along it (`CHANGE_PLAYS`). */
  public readonly ridden: boolean;
  /** Room the camera keeps beside what it frames, pixels, for what the step writes there: its stations' cards. */
  public readonly cameraRoom: Partial<Padding>;
  /** What it draws with besides its change. */
  private readonly context: StepContext;
  /** The stretch an opening grows or a closure retracts, for good or for a spell: `null` for any other kind. */
  private readonly stretch: ChangeStretch | null;
  /** The stretch's segments, with their track. */
  private readonly segments: StretchTrack[];
  /** The way a camera follows through it, with its track. */
  private readonly path: StretchTrack[];
  /** Where its front stops, km along the way it runs (`stopsAlong`). */
  private readonly stops: number[];
  /** It retracts: its front runs from the stretch's far end back to the network that stays. */
  private readonly retracts: boolean;

  public constructor(change: ChangeOnMap, context: StepContext) {
    this.change = change;
    this.context = context;
    this.stretch = 'stretch' in change ? change.stretch : null;
    this.retracts = change.kind === 'close' || change.kind === 'suspend';
    this.segments = withTrack(this.stretch?.segments ?? [], context.index);
    this.path = withTrack(this.stretch?.path ?? [], context.index);
    this.stops = this.stretch ? stopsAlong(this.stretch, this.retracts) : [];
    const play = CHANGE_PLAYS[change.kind];
    this.ridden = play.ridden;
    this.cameraRoom = change.stationChanges.length > 0 ? STATION_CARD_ROOM : {};
    // A spell whose return comes next is held only for its caption to be read: the return follows.
    const brief = (change.kind === 'suspend' || change.kind === 'stationSuspend') && change.brief;
    this.holdSeconds = brief ? BRIEF_SPELL_HOLD_SECONDS : play.holdSeconds;
    this.drawSeconds = play.ridden
      ? Math.max(MIN_DRAW_SECONDS, growthSeconds(this.stops, this.stretch?.totalKm ?? 0, GROWTH_PACE[context.view]))
      : play.drawSeconds;
  }

  /**
   * Whether the step has its say over the network under it at a phase, as its kind does it (the
   * engine's scene, `SceneMoment.stepping`). An opening, or a return, has it from the start, so the
   * track on the map makes room before it draws in. A closure, or a suspension, only as it starts
   * retracting its stretch: while the camera gets there the stretch stands whole. A spell's marks on its
   * stretch are the step's as long as it has its say. An identity change has its lines blend as it
   * draws, and stay blended while it is held.
   *
   * @param phase - The phase it is in.
   * @param progress - How far through its drawing time it is, linear: 0 before it draws, 1 once drawn.
   * @returns The network under it.
   */
  public baseAt(phase: Phase, progress: number): BaseNetwork {
    switch (this.change.kind) {
      case 'open':
      case 'resume': {
        return STEPPING_BASE;
      }
      case 'close':
      case 'suspend': {
        return phase === 'pre' ? UNTOUCHED_BASE : STEPPING_BASE;
      }
      case 'identity': {
        return phase === 'pre' ? UNTOUCHED_BASE : { stepping: true, blend: easeInOut(progress) };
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
   * station; or the track on the map of the lines changing colour.
   *
   * @returns Points around the change.
   */
  public cameraPoints(): LngLat[] {
    const { change } = this;
    const { index } = this.context;
    switch (change.kind) {
      case 'open':
      case 'resume':
      case 'close':
      case 'suspend': {
        return this.segments.flatMap(part => part.track.coordinates);
      }
      case 'identity': {
        return change.track.flatMap(segment => required(index.segments[segment], `segment ${segment}`).coordinates);
      }
      case 'infill':
      case 'stationResume':
      case 'stationClose':
      case 'stationSuspend':
      case 'rename': {
        return [index.coordOf(change.station)];
      }
    }
  }

  /**
   * Where the change starts on the map, for a camera that follows it as it is drawn: where a stretch
   * starts growing, or its far end, where a closed one starts retracting; else the first point it frames.
   *
   * @returns The point, or `null` for a change with none.
   */
  public startPoint(): LngLat | null {
    if (!this.stretch) return this.cameraPoints()[0] ?? null;
    const part = this.retracts ? this.path.at(-1) : this.path[0];
    if (!part) return null;
    const points = part.fromStationA ? part.track.coordinates : part.track.reversedCoordinates;
    return (this.retracts ? points.at(-1) : points[0]) ?? null;
  }

  /**
   * Where a camera following a stretch as it is drawn ends: where it has grown to, or, a closed one,
   * retracted to (`startPoint` the other way).
   *
   * @returns The point, or `null` for a change with no stretch.
   */
  public endPoint(): LngLat | null {
    if (!this.stretch) return null;
    const part = this.retracts ? this.path[0] : this.path.at(-1);
    if (!part) return null;
    const points = part.fromStationA ? part.track.coordinates : part.track.reversedCoordinates;
    return (this.retracts ? points[0] : points.at(-1)) ?? null;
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
    for (const stationChange of this.change.stationChanges)
      if (frame.snapshot.stations.has(stationChange.station) || drawing.reached.has(stationChange.station))
        drawing.changed.set(stationChange.station, stationChange);
  }

  /**
   * How strongly the marks of the spell the step starts or ends show: a suspension's come once its
   * colour has drained, as it holds; a return's go as it starts lighting up. Any other step's track has none.
   *
   * @param frame - The frame.
   * @returns 0..1.
   */
  private marksAt(frame: StepFrame): number {
    if (this.change.kind === 'suspend') return easeInOut(clamp(frame.holdProgress / PAUSE_MARKS_FADE, 0, 1));
    if (this.change.kind === 'resume') return 1 - easeInOut(clamp(frame.progress / PAUSE_MARKS_FADE, 0, 1));
    return 1;
  }

  /**
   * Draws the change itself, as its kind does.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawChange(frame: StepFrame, drawing: StepDrawing): void {
    const { change } = this;
    switch (change.kind) {
      case 'open':
      case 'resume': {
        this.drawOpening(change.stretch, frame, drawing);
        return;
      }
      case 'close':
      case 'suspend': {
        this.drawClosing(change.stretch, frame, drawing);
        return;
      }
      case 'infill':
      case 'stationResume': {
        // The lines that call there once it has played.
        for (const line of change.lines) this.reach(frame, drawing, change.station, line);
        if (drawing.reached.has(change.station)) drawing.highlighted.add(change.station);
        return;
      }
      case 'stationClose':
      case 'stationSuspend': {
        this.drawStationClosing(change, frame, drawing);
        return;
      }
      case 'rename': {
        // It pulses as it takes its name on the step's date; its label says the one it had, struck through.
        if (frame.snapshot.stations.has(change.station)) drawing.highlighted.add(change.station);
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
   * @param totalKm - How far the front runs in all.
   * @param seconds - How long it has drawn, at 1×.
   * @returns The distance.
   */
  private frontRunKm(totalKm: number, seconds: number): number {
    if (this.ridden) return frontKmAt(seconds, this.stops, totalKm, GROWTH_PACE[this.context.view]);
    return totalKm * easeInOut(clamp(seconds / this.drawSeconds, 0, 1));
  }

  /**
   * An opening, or a return: each segment drawn up to the growth front, a glowing head where it is
   * still growing, the stations the front has passed marked, its transfers linked as it gets there, and,
   * ridden, where a camera following it looks from, gliding past the stations the front stops at.
   *
   * @param stretch - Its stretch.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawOpening(stretch: ChangeStretch, frame: StepFrame, drawing: StepDrawing): void {
    const elapsed = frame.progress * this.drawSeconds;
    const frontAt = (seconds: number) => this.frontRunKm(stretch.totalKm, seconds);
    const frontKm = frontAt(elapsed);
    for (const part of this.segments) this.drawSegment(frame, drawing, part, frontKm);
    if (this.ridden && this.path.length > 0) drawing.chase = chaseAlong(this.path, chaseKmAt(elapsed, this.drawSeconds, frontAt));
    for (const reached of stretch.stations) {
      if (reached.km > frontKm + 1e-9) break;
      for (const line of reached.lines) this.reach(frame, drawing, reached.station, line);
      if (reached.stop && drawing.reached.has(reached.station)) drawing.highlighted.add(reached.station);
    }
    this.linkTransfers(stretch, frame, drawing);
  }

  /**
   * Draws one segment of a stretch as far as the front has got along it: grown so far, or what a
   * retreat has left. New track stands out; closing track does not.
   *
   * @param frame - The frame.
   * @param drawing - Filled in place.
   * @param part - The segment, with its track.
   * @param frontKm - How far the growth front has travelled.
   */
  private drawSegment(frame: StepFrame, drawing: StepDrawing, part: StretchTrack, frontKm: number): void {
    const { track, lines } = part;
    const drawnKm = Math.min(track.lengthKm, frontKm - part.startKm);
    if (lines.length === 0 || drawnKm <= 0) return;
    const coordinates = part.fromStationA
      ? sliceAlong(track.coordinates, track.distances, drawnKm)
      : sliceAlong(track.reversedCoordinates, track.reversedDistances, drawnKm);
    // Offsets are relative to the direction the points run, so a segment drawn B→A flips its side.
    const direction = part.fromStationA ? 1 : -1;
    if (!this.retracts) drawing.highlight = 1 - frame.holdProgress;
    const into = drawnKm < track.lengthKm ? drawing.growing : drawing.lines;
    const planned = this.stretch?.planned === true;
    for (const line of lines)
      into.features.push(lineFeature(coordinates, frame.state.baseColor(line), offsetFor(frame.snapshot.sideBySide, track, line) * direction, 1, '', planned));
    const tip = coordinates.at(-1);
    const [first] = lines;
    if (drawnKm < track.lengthKm && tip && first) drawing.heads.features.push(pointFeature(tip, { color: frame.state.baseColor(first) }));
  }

  /**
   * Links each transfer an opening makes once both its stations are on the map, one of them reached:
   * the interchange shows as the front gets there, not once the whole stretch has drawn.
   *
   * @param stretch - Its stretch.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private linkTransfers(stretch: ChangeStretch, frame: StepFrame, drawing: StepDrawing): void {
    const { index } = this.context;
    const onMap = (station: StationId) => frame.snapshot.stations.has(station) || drawing.reached.has(station);
    for (const [station, other] of stretch.transfers) {
      if (!onMap(station) || !onMap(other)) continue;
      drawing.links.features.push(lineFeature([index.coordOf(station), index.coordOf(other)], '', 0));
      drawing.linked.add(station).add(other);
    }
  }

  /**
   * A stretch closing, or suspended: one front retracting from its far end back to the network that
   * stays, over the grey of track gone for good, or the faded track of what closes for a spell. Ridden, at an opening's pace, a station left with no
   * line fading while the front stops at it, and a camera following it as an opening's does; any other
   * station, and every one of a sweep, fades as the step plays. A suspension's stations stay, going
   * out of service as it plays.
   *
   * @param stretch - Its stretch.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawClosing(stretch: ChangeStretch, frame: StepFrame, drawing: StepDrawing): void {
    const elapsed = frame.progress * this.drawSeconds;
    const frontAt = (seconds: number) => stretch.totalKm - this.frontRunKm(stretch.totalKm, seconds);
    const frontKm = frontAt(elapsed);
    for (const part of this.segments) this.drawSegment(frame, drawing, part, frontKm);
    const { closingOnly } = frame.snapshot;
    if (this.ridden) {
      const pace = GROWTH_PACE[this.context.view];
      if (this.path.length > 0) drawing.chase = chaseAlong(this.path, chaseKmAt(elapsed, this.drawSeconds, frontAt), true);
      // The stations it takes off the map, in the order the front gets to them: the stops, each with its time.
      const leaving = stretch.stations.filter(station => station.stop).toReversed();
      const arrivals = arrivalSeconds(this.stops, stretch.totalKm, pace);
      for (const [order, { station }] of leaving.entries()) {
        const arrived = arrivals[order];
        if (arrived !== undefined && closingOnly.has(station)) drawing.fading.set(station, 1 - clamp((elapsed - arrived) / pace.stationSeconds, 0, 1));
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
    const suspended = this.change.kind === 'suspend';
    for (const station of closingOnly)
      if (!drawing.fading.has(station)) (suspended ? drawing.outOfService : drawing.fading).set(station, suspended ? gone : 1 - gone);
  }

  /**
   * Lines stop calling at a station they still run through, for good or for a spell: the track stays,
   * and the dot fades unless another line still calls there; for a spell, it empties instead.
   *
   * @param change - The change.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawStationClosing(change: Extract<ChangeOnMap, { kind: 'stationClose' | 'stationSuspend' }>, frame: StepFrame, drawing: StepDrawing): void {
    const { station } = change;
    if (!frame.snapshot.stations.has(station) || change.staysServed) return;
    const gone = easeInOut(frame.progress);
    // For a spell it stays, out of service, for its lines to call at again.
    if (change.kind === 'stationSuspend') drawing.outOfService.set(station, gone);
    else drawing.fading.set(station, 1 - gone);
  }

  /**
   * Marks a station as reached this frame by a line calling there, in its colour.
   *
   * @param frame - The frame.
   * @param drawing - The drawing to mark it in.
   * @param station - The station id.
   * @param line - The line reaching it, as drawn.
   */
  private reach(frame: StepFrame, drawing: StepDrawing, station: StationId, line: LineId): void {
    const served = drawing.reached.get(station) ?? new Map<LineId, string>();
    served.set(line, frame.state.baseColor(line));
    drawing.reached.set(station, served);
  }
}
