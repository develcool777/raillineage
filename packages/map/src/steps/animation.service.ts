import type { ChangeOnMap, ChangeStretch } from '@raillineage/engine/changeOnMap.types';
import type { NetworkGeometry } from '@raillineage/engine/geometry.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import { sliceFrom } from '@raillineage/utils/geometry.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { lineFeature, pointFeature } from '../layers/snapshot.utils';
import { offsetFor } from '../layers/style.utils';
import type { StretchTrack } from '../planning/camera.types';
import { easeInOut } from '../planning/easing.utils';
import { frontKmAt } from '../planning/growth.utils';
import { withTrack } from '../planning/ride.utils';
import type { Phase, StepTiming } from '../planning/schedule.types';
import { PAUSE_MARKS_FADE, STEPPING_BASE, UNTOUCHED_BASE } from './animation.constants';
import type { BaseNetwork, StepDrawing, StepFrame } from './animation.types';

/**
 * How a step draws, whatever its kind: what it asks of the network under it at each phase, and what it
 * draws each frame, at the times its schedule gives it (`StepTiming`). A stretch
 * opening grows along its track as a train runs, linking its interchanges as it gets there; a stretch
 * closing retracts the same way, back to the network that stays; a stretch suspended for a spell drains
 * to its faded colour in one sweep, its marks showing as it holds, and lights up along it again as it
 * comes back; a station appears, fades, or pulses under a new name; lines blend into their own colours.
 * What the change does is the facts' (`NetworkFacts.changeOnMap`), when it does it the schedule's, and
 * where the camera is the camera plan's (`CameraPlan`): this only draws it.
 */
export class StepAnimation {
  /** The change being played, as the map plays it (`NetworkFacts.changeOnMap`). */
  public readonly change: ChangeOnMap;
  /** When it plays: ridden or not, how long it draws and is held, which way its front runs, its stops, when it gets to each, and its pace. */
  public readonly timing: StepTiming;
  /** Where the network's track and stations are, by id (the facts'). */
  private readonly geometry: NetworkGeometry;
  /** The stretch an opening grows or a closure retracts, for good or for a spell: `null` for any other kind. */
  private readonly stretch: ChangeStretch | null;
  /** The stretch's segments, with their track. */
  private readonly segments: StretchTrack[];

  /**
   * @param change - The change, as the map plays it.
   * @param timing - When it plays, as its schedule times it (`Schedule.timing`).
   * @param geometry - Where the network's track and stations are, by id.
   */
  public constructor(change: ChangeOnMap, timing: StepTiming, geometry: NetworkGeometry) {
    this.change = change;
    this.timing = timing;
    this.geometry = geometry;
    this.stretch = 'stretch' in change ? change.stretch : null;
    this.segments = withTrack(this.stretch?.segments ?? [], geometry);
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
   * An opening, or a return: each segment drawn up to the growth front, a glowing head where it is
   * still growing, the stations the front has passed marked, and its transfers linked as it gets there.
   *
   * @param stretch - Its stretch.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawOpening(stretch: ChangeStretch, frame: StepFrame, drawing: StepDrawing): void {
    const frontKm = frontKmAt(frame.progress * this.timing.drawSeconds, this.timing, stretch.totalKm);
    for (const part of this.segments) this.drawSegment(frame, drawing, part, frontKm);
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
    const coordinates = sliceFrom(track, part.fromStationA, drawnKm);
    // Offsets are relative to the direction the points run, so a segment drawn B→A flips its side.
    const direction = part.fromStationA ? 1 : -1;
    if (!this.timing.retracts) drawing.highlight = 1 - frame.holdProgress;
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
    const { geometry } = this;
    const onMap = (station: StationId) => frame.snapshot.stations.has(station) || drawing.reached.has(station);
    for (const [station, other] of stretch.transfers) {
      if (!onMap(station) || !onMap(other)) continue;
      drawing.links.features.push(lineFeature([geometry.coordinateOf(station), geometry.coordinateOf(other)], '', 0));
      drawing.linked.add(station).add(other);
    }
  }

  /**
   * A stretch closing, or suspended: one front retracting from its far end back to the network that
   * stays, over the grey of track gone for good, or the faded track of what closes for a spell. Ridden, at an opening's pace, a station left with no
   * line fading while the front stops at it; any other station, and every one of a sweep, fades as the
   * step plays. A suspension's stations stay, going
   * out of service as it plays.
   *
   * @param stretch - Its stretch.
   * @param frame - The frame.
   * @param drawing - Filled in place.
   */
  private drawClosing(stretch: ChangeStretch, frame: StepFrame, drawing: StepDrawing): void {
    const { ridden, drawSeconds, arrivals, pace } = this.timing;
    const elapsed = frame.progress * drawSeconds;
    const frontKm = frontKmAt(elapsed, this.timing, stretch.totalKm);
    for (const part of this.segments) this.drawSegment(frame, drawing, part, frontKm);
    const { closingOnly } = frame.snapshot;
    if (ridden) {
      // The stations it takes off the map, in the order the front gets to them: the stops, each with when the front gets there.
      const leaving = stretch.stations.filter(station => station.stop).toReversed();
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
