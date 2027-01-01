import type { TrainService } from '@raillineage/engine/trains.service';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import { DAY_MS } from '@raillineage/utils/date.utils';
import { clamp } from '@raillineage/utils/number.utils';
import { required } from '@raillineage/utils/required.utils';
import { UNTOUCHED_BASE } from '../steps/animation.constants';
import type { StepAnimation } from '../steps/animation.service';
import type { BaseNetwork, StepDrawing } from '../steps/animation.types';
import { emptyDrawing, sameBase } from '../steps/animation.utils';
import { NEW_LABEL_FADE_FRACTION } from '../transitMap.constants';
import type { TimeState } from '../transitMap.types';
import { timeStateOf } from '../transitMap.utils';
import type { FrameOutcome, FrameParts } from './frame.types';
import type { NetworkSnapshot, StationLines } from './snapshot.types';
import { buildNetworkSnapshot } from './snapshot.utils';
import type { RenderState } from './style.types';
import { linesAsDrawn } from './style.utils';
import { TRAIN_TIME_LAPSE } from './trains.constants';
import { trainsAt } from './trains.utils';

/** The stations on the map in a frame: each one's lines, how far out of service each is, and those new to the map. */
type StationsOnMap = { stations: Map<StationId, StationLines>; outOfService: Map<StationId, number>; appearing: Set<StationId> };

/**
 * The stations on the map this frame, and how far out of service each is: the network's, those the
 * step playing has reached, and those out of service for a spell until a line coming back reaches one.
 * Those it reaches that the network under it has nowhere, not even out of service, are new to the map.
 *
 * @param snapshot - The network on the map.
 * @param drawing - What the step playing adds to it.
 * @returns Each station's lines, each one's out of service, 0..1, and those new to the map.
 */
const stationsOnMap = (snapshot: NetworkSnapshot, drawing: StepDrawing): StationsOnMap => {
  const stations = new Map<StationId, StationLines>([...snapshot.stations].map(([station, lines]) => [station, new Map(lines)]));
  const appearing = new Set<StationId>();
  for (const [station, lines] of drawing.reached) {
    if (!snapshot.stations.has(station) && !snapshot.outOfService.has(station)) appearing.add(station);
    for (const [lineId, color] of lines) stations.set(station, (stations.get(station) ?? new Map<LineId, string>()).set(lineId, color));
  }
  const outOfService = new Map(drawing.outOfService);
  for (const [station, lines] of snapshot.outOfService) {
    if (drawing.reached.has(station)) continue;
    stations.set(station, new Map(lines));
    outOfService.set(station, 1);
  }
  return { stations, outOfService, appearing };
};

/**
 * Draws each frame on the layers: the network snapshot when the cursor moved, the step playing asks
 * something else of it, or the theme or the words changed; then the playing step and the stations, as
 * the play's time has them, so a frame at a time is the same however the play got there. A frame on
 * which none of them moved sends the map nothing, so MapLibre is left to pan and zoom. Knows no map,
 * only the layers; what outlasts a network (what the layers and the minimap hold) stays with them.
 */
export class FrameRenderer {
  /** The network, its history, the player and the layers. */
  private readonly parts: FrameParts;
  /** Everything already on the map at the cursor. */
  private snapshot: NetworkSnapshot | null = null;
  /** The snapshot needs rebuilding: the theme or the words changed. */
  private stale = true;
  /** The changes done when the snapshot was built. */
  private cursor = 0;
  /** What the step playing asked of the network when the snapshot was built. */
  private base: BaseNetwork = UNTOUCHED_BASE;
  /** The step playing, as last drawn: drawn again only once it moves. */
  private drawing = emptyDrawing();
  /** The step playing when last drawn, as it plays: another view times it anew. */
  private drawnAnimation: StepAnimation | null = null;
  /** Where the step playing stood when last drawn: its phase and how far through it. */
  private stepDrawnAt = '';
  /** How many of the step playing's new stations had appeared when last told, by its change's place in the history: each step counts them from none. */
  private revealed: { step: number | null; count: number } = { step: null, count: 0 };
  /** The trains the network runs at the cursor, until it moves; `null` to ask again. */
  private service: TrainService | null = null;
  /** Clock day, cursor, progress to a hundredth and playing state at the last time state, to give one only on change. */
  private lastTimeKey = '';

  public constructor(parts: FrameParts) {
    this.parts = parts;
  }

  /** Rebuilds the snapshot next frame: the theme or the words changed. */
  public redraw(): void {
    this.stale = true;
  }

  /**
   * Everything that decides how lines look this frame.
   *
   * @returns The render state.
   */
  public renderState(): RenderState {
    const { facts, player, baseColor } = this.parts;
    return {
      geometry: facts,
      scene: moment => facts.scene(moment),
      lineName: line => facts.line(line).name,
      cursor: player.cursor,
      base: player.base,
      baseColor,
    };
  }

  /**
   * Lines as this frame draws them, by the rule the network's features were drawn by.
   *
   * @param lines - The line ids.
   * @returns The ids drawn.
   */
  public asDrawn(lines: readonly LineId[]): LineId[] {
    return linesAsDrawn(this.renderState(), lines);
  }

  /**
   * Draws a frame.
   *
   * @param now - The frame time.
   * @param selected - The station ringed on the map, if any.
   * @returns What the app is told.
   */
  public draw(now: number, selected: StationId | null): FrameOutcome {
    const { player, stations: stationLayer, minimap } = this.parts;
    const state = this.renderState();
    const refreshed = this.stale || state.cursor !== this.cursor || !sameBase(state.base, this.base);
    if (refreshed) this.refreshSnapshot(state);
    const snapshot = required(this.snapshot ?? undefined, 'the snapshot the first frame builds');
    const stepMoved = this.drawStep(state, snapshot, refreshed);
    const { drawing } = this;
    this.drawTrains(now, state, snapshot);
    minimap?.flush(now);

    // How each station looks is the step's at the play's time: unmoved, it is as drawn.
    if (refreshed || stepMoved) {
      const { stations, outOfService, appearing } = stationsOnMap(snapshot, drawing);
      stationLayer.update({
        stations,
        interchanges: this.interchangesOf(state, snapshot, drawing),
        planned: snapshot.plannedStations,
        highlighted: drawing.highlighted,
        appearing,
        since: drawing.since,
        fading: drawing.fading,
        outOfService,
        suspending: new Set(drawing.outOfService.keys()),
        statuses: snapshot.statuses,
        gone: snapshot.goneStations.features.map(feature => feature.properties.id),
        changed: drawing.changed,
        cards: new Map([...drawing.changed].map(([station, change]) => [station, this.parts.text().change(change)])),
        newLabelOpacity: clamp((1 - player.holdProgress) / NEW_LABEL_FADE_FRACTION, 0, 1),
      });
    }

    const step = player.active?.change.index ?? null;
    const count = drawing.highlighted.size;
    const before = step === this.revealed.step ? this.revealed.count : 0;
    this.revealed = { step, count };
    return {
      revealed: count === before ? null : count,
      selectionGone: selected !== null && !snapshot.stations.has(selected) && !drawing.reached.has(selected),
      refreshed,
    };
  }

  /**
   * The playhead and the network's size, when the day, the cursor, the change's progress (to a
   * hundredth) or the playing state changed since last asked.
   *
   * @returns The time state, or `null` when nothing changed.
   */
  public timeState(): TimeState | null {
    const { player, facts } = this.parts;
    const { playhead, playing } = player;
    const key = `${Math.floor(playhead.time / DAY_MS)}|${playhead.cursor}|${facts.playheads.hundredths(playhead.progress)}|${playing}|${player.inPlan}`;
    if (key === this.lastTimeKey) return null;
    this.lastTimeKey = key;
    return timeStateOf(facts, playhead, { inPlan: player.inPlan, playing });
  }

  /**
   * Draws the step playing again on the map and the minimap, if it moved since last drawn, plays
   * otherwise (another view), or the network under it was built again: paused, it stands as it is and
   * costs nothing.
   *
   * @param state - The render state.
   * @param snapshot - The network on the map.
   * @param refreshed - The network under it was built again this frame.
   * @returns Whether it was drawn.
   */
  private drawStep(state: RenderState, snapshot: NetworkSnapshot, refreshed: boolean): boolean {
    const { player, activeStep, minimap } = this.parts;
    const animation = player.active?.animation ?? null;
    const drawnAt = `${player.phase}|${player.progress}|${player.holdProgress}`;
    if (!refreshed && animation === this.drawnAnimation && drawnAt === this.stepDrawnAt) return false;
    this.drawnAnimation = animation;
    this.stepDrawnAt = drawnAt;
    this.drawing = this.drawActive(state, snapshot);
    activeStep.update(this.drawing);
    this.parts.network.marks(this.drawing.marks);
    this.parts.pills.marks(this.drawing.marks);
    minimap?.setActive({ type: 'FeatureCollection', features: [...this.drawing.lines.features, ...this.drawing.growing.features] });
    return true;
  }

  /**
   * What the change playing draws this frame: nothing while the camera gets there.
   *
   * @param state - The render state.
   * @param snapshot - The network on the map.
   * @returns The drawing.
   */
  private drawActive(state: RenderState, snapshot: NetworkSnapshot): StepDrawing {
    const { player } = this.parts;
    const drawing = emptyDrawing();
    if (player.active && player.drawing)
      player.active.animation.draw({ state, snapshot, progress: player.progress, holdProgress: player.holdProgress }, drawing);
    return drawing;
  }

  /**
   * The stations drawn as interchanges this frame: the network's, and those the step playing has
   * reached or linked so far as the step leaves them, once it has played.
   *
   * @param state - The render state.
   * @param snapshot - The network on the map.
   * @param drawing - What the step playing adds to it.
   * @returns The stations.
   */
  private interchangesOf(state: RenderState, snapshot: NetworkSnapshot, drawing: StepDrawing): ReadonlySet<StationId> {
    const touched = new Set([...drawing.reached.keys(), ...drawing.linked]);
    if (touched.size === 0) return snapshot.interchanges;
    const after = this.parts.facts.scene({ cursor: state.cursor + 1, stepping: false });
    const interchanges = snapshot.interchanges.difference(touched);
    for (const station of touched) if (after.stations.get(station)?.interchange) interchanges.add(station);
    return interchanges;
  }

  /**
   * Rebuilds the snapshot of the network on the map, from the engine's scene at the cursor as the step
   * playing has it, and sends it to the layers.
   *
   * @param state - The render state.
   */
  private refreshSnapshot(state: RenderState): void {
    const scene = this.parts.facts.scene({ cursor: state.cursor, stepping: state.base.stepping });
    this.snapshot = buildNetworkSnapshot(state, scene, this.parts.text());
    this.cursor = state.cursor;
    this.base = state.base;
    this.parts.network.update(this.snapshot);
    this.parts.pills.update(this.snapshot);
    this.parts.minimap?.setNetwork(this.snapshot);
    this.service = null;
    this.stale = false;
  }

  /**
   * Moves the trains to where they are this frame, on their own clock, or takes them off once they are turned off.
   *
   * @param now - The frame time.
   * @param state - The render state.
   * @param snapshot - The network on the map.
   */
  private drawTrains(now: number, state: RenderState, snapshot: NetworkSnapshot): void {
    const { motion, facts, player, showTrains } = this.parts;
    if (!showTrains()) {
      motion.show('trains', []);
      return;
    }
    this.service ??= facts.asOf(player.playhead).trains();
    motion.show('trains', trainsAt(this.service.placesAt((now / 1000) * TRAIN_TIME_LAPSE), state, snapshot.sideBySide));
  }
}
