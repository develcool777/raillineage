import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { ChangeInfo, Playhead } from '@raillineage/engine/facts.types';
import type { StationId } from '@raillineage/parser/network.types';
import { FrameRenderer } from '../layers/frame.service';
import { OverlayController } from '../overlay/controller.service';
import { CLOSE_UP_ZOOM } from '../planning/camera.constants';
import { CameraPlan } from '../planning/camera.service';
import { SELECTED_STATION_ZOOM, SELECT_FLY_MS } from '../transitMap.constants';
import { arrivalPlayhead } from '../transitMap.utils';
import { END_OVERVIEW_MS, MAX_TILE_WAIT_SECONDS } from './playback.constants';
import type { NetworkParts, PlaybackOptions } from './playback.types';
import { Player } from './player.service';
import type { PlayerEvent } from './player.types';

/**
 * The history played on the map: each frame, the player's clock moved on (held while the map's tiles
 * load where a change arrives), the camera set where its plan has it then, and the moment drawn and
 * reported; each change's camera planned as it starts, and the change captioned; a jump drawn at once,
 * the camera left where it is; the whole network in view at the end; another network taken up where its
 * `arrival` says, or the view or the panels over the map changed, with the change playing carried
 * across. The selected station's ring shows only while the moment has the station. `TransitMap` runs it
 * from its frame loop, commands and effects.
 */
export class Playback {
  /** The map's parts and what it reports to. */
  private readonly options: PlaybackOptions;
  /** The network drawn now, with its player and frames: made again for another. */
  private parts: NetworkParts;
  /** A route, a reach or coverage over the network, whichever network it is. */
  private readonly overlay: OverlayController;
  /** The selected station is off the map at the moment shown: its ring hidden until it is back. */
  private selectionAway = false;
  /** Real seconds the playing change has waited, at the end of its camera move, for the map's tiles. */
  private tileWait = 0;

  public constructor(options: PlaybackOptions) {
    const { props, layers, camera, notify } = options;
    this.options = options;
    this.parts = this.partsFor(props().facts);
    this.overlay = new OverlayController({
      route: layers.route,
      reach: layers.reach,
      coverage: layers.coverage,
      camera,
      facts: () => this.parts.facts,
      moment: () => this.parts.player.playhead,
      theme: () => props().theme,
      text: () => props().text,
      report: result => notify('overlay', result),
    });
    this.jumped();
  }

  /** The network drawn now. */
  public get facts(): NetworkFacts {
    return this.parts.facts;
  }

  /** The clock and the step playing. */
  public get player(): Player {
    return this.parts.player;
  }

  /** Where the camera is as the network drawn now plays: what the camera is set from each frame. */
  public get plan(): CameraPlan {
    return this.parts.plan;
  }

  /**
   * One frame: the clock moved on, then, once the map is ready, the moment drawn and reported.
   *
   * @param now - The frame time.
   * @param seconds - The time since the last frame.
   * @param ready - Whether the map's layers are installed.
   */
  public frame(now: number, seconds: number, ready: boolean): void {
    const { player } = this.parts;
    this.handle(player.tick(ready && this.waitsForTiles(seconds) ? 0 : seconds));
    if (ready) this.draw(now, seconds);
  }

  /**
   * Moves to a playhead: playing, it plays on from there; paused, it stays paused.
   *
   * @param to - Where to.
   */
  public seek(to: Playhead): void {
    this.partsNow().player.seek(to);
    this.jumped();
  }

  /**
   * Plays: on from here, or from a playhead.
   *
   * @param from - Where from: here, unless given.
   */
  public play(from?: Playhead): void {
    this.partsNow().player.play(from);
    if (from) this.jumped();
  }

  /** Pauses where it is. */
  public pause(): void {
    this.parts.player.pause();
  }

  /** Finishes the change playing now, or goes to the next one. */
  public skip(): void {
    this.handle(this.partsNow().player.skip());
  }

  /**
   * A year back or on.
   *
   * @param direction - Back (-1) or on (1).
   */
  public stepYear(direction: -1 | 1): void {
    this.partsNow().player.stepYear(direction);
    this.jumped();
  }

  /** To just before the change before the one playing, or the last played: playing, it plays again. */
  public previousChange(): void {
    this.partsNow().player.previousChange();
    this.jumped();
  }

  /**
   * Fits the whole network in view, its extent: one with no track leaves the camera where it is.
   *
   * @param durationMs - How long the move takes.
   */
  public fitNetwork(durationMs: number): void {
    const { extent } = this.parts.facts;
    if (extent) this.options.camera.fit(extent, Infinity, durationMs);
  }

  /**
   * Comes down to a station of the network the props name, at street level, keeping the view's tilt:
   * in 3D, among its buildings.
   *
   * @param station - The station.
   * @param durationMs - How long the move takes.
   */
  public closeUp(station: StationId, durationMs: number): void {
    this.options.camera.easeTo(this.partsNow().facts.coordinateOf(station), CLOSE_UP_ZOOM, durationMs);
  }

  /** The `facts` prop changed: draws the network it gives on the same map, where `arrival` says, the camera where it is, its overlay worked out on it. */
  public showNetwork(): void {
    if (this.parts.facts === this.options.props().facts) return;
    this.partsNow();
    this.drawOverlay();
    this.jumped();
  }

  /**
   * The `viewMode` prop changed. Into 3D the buildings and the trains rise and the camera comes down to them; back, it
   * lies flat and faces north. The change playing goes on as now seen, from as far as it had got, its
   * camera planned again from there (`CameraDirector.turn`): still on its way to it, the camera frames it
   * as now seen, and the change waits for it; in 3D the camera rides along it from where it has grown to.
   */
  public showView(): void {
    const { player } = this.parts;
    this.options.layers.stand(this.options.props().viewMode === '3d');
    player.rebuild();
    this.retimed(this.options.camera.turn(player.step, player.seconds));
  }

  /**
   * The `cover` prop changed: the panels over the map's edges moved, what is drawn staying where it is,
   * and a camera following playback goes on from there, the change playing framed in the room they leave
   * (`CameraDirector.cover`).
   */
  public showCover(): void {
    const { player } = this.parts;
    this.retimed(this.options.camera.cover(this.options.props().cover, player.step, player.seconds));
  }

  /**
   * Draws the network again next frame.
   *
   * @param instant - Show the stations at once, with no pop-in.
   */
  public redraw(instant = false): void {
    this.parts.frames.redraw(instant);
  }

  /** Draws the overlay the props ask for, and the network behind it. */
  public drawOverlay(): void {
    const { overlay, boundary } = this.options.props();
    this.overlay.draw(overlay, boundary);
    this.applyBackdrop();
  }

  /** Fades the network behind a route or a reach; else brings forward the lines in focus, read as the frame draws them, so what is focused is what is drawn. */
  public applyBackdrop(): void {
    const { focusedLines } = this.options.props();
    this.options.layers.applyBackdrop(this.overlay.backdrop, focusedLines && this.parts.frames.asDrawn(focusedLines));
  }

  /**
   * Rings a station selected and flies to it, or takes the ring off: shown at once, until the moment
   * takes the station off the map.
   *
   * @param station - The station, or `null`.
   */
  public select(station: StationId | null): void {
    this.selectionAway = false;
    this.options.layers.stations.select(station);
    if (station) this.options.camera.easeTo(this.parts.facts.coordinateOf(station), SELECTED_STATION_ZOOM, SELECT_FLY_MS);
  }

  /**
   * The parts of the network the props name, made if they are another's: a command acts on the props
   * the map has, and before it is ready, `facts`' effect waits while a command does not.
   *
   * @returns The parts.
   */
  private partsNow(): NetworkParts {
    const { facts } = this.options.props();
    if (facts !== this.parts.facts) {
      this.parts = this.partsFor(facts);
      this.options.minimap?.frame(facts.extent);
    }
    return this.parts;
  }

  /**
   * What a network is drawn with: its player, where `arrival` says; its camera's plan, each change
   * planned as the player gets to it (`CameraDirector.plannerOf`); and its frames, on the map's own layers.
   *
   * @param facts - The network.
   * @returns Its parts.
   */
  private partsFor(facts: NetworkFacts): NetworkParts {
    const { props, layers, minimap, camera } = this.options;
    const plan = new CameraPlan(facts);
    const player = new Player(facts, props, camera.plannerOf(plan));
    player.seek(arrivalPlayhead(facts.playheads, props().arrival));
    const frames = new FrameRenderer({
      facts,
      player,
      network: layers.network,
      activeStep: layers.activeStep,
      motion: layers.motion,
      stations: layers.stations,
      pills: layers.pills,
      showTrains: () => props().trains,
      minimap,
      baseColor: line => facts.colorOf(line)[props().theme],
      text: () => props().text,
    });
    return { facts, player, plan, frames };
  }

  /**
   * Reacts to what the player did.
   *
   * @param events - The player's events.
   */
  private handle(events: PlayerEvent[]): void {
    for (const event of events) {
      if (event.type === 'stepStart') this.onStepStart(event.change);
      else if (event.type === 'stepEnd') this.onStepEnd(event.change);
      else this.onPlaybackEnd();
    }
  }

  /**
   * Redraws at once after a jump in time, nothing pulsing; the caption is the change left drawn in part,
   * if any. The camera stays where it is, the plan let go, until the next change takes it.
   */
  private jumped(): void {
    const { player, plan, frames } = this.parts;
    const active = player.active;
    plan.release();
    this.tileWait = 0;
    this.options.layers.stations.resetPulses();
    if (active) frames.stepStarted();
    frames.redraw(true);
    this.options.notify('step', active?.change ?? null);
  }

  /**
   * The change playing has its camera planned again: it waits for the camera's move as now planned.
   *
   * @param leadIn - Its lead-in, from its start; `null` where it keeps its own.
   */
  private retimed(leadIn: number | null): void {
    if (leadIn !== null) this.parts.player.retimeLeadIn(leadIn);
  }

  /**
   * Announces a starting change, its camera already planned as the player got to it: it starts drawing
   * as the camera arrives. One the frame went past whole (a skip, a speed that fast) has nothing left to
   * announce.
   *
   * @param change - The change that started.
   */
  private onStepStart(change: ChangeInfo): void {
    const { player, frames } = this.parts;
    const active = player.active;
    if (active?.change.index !== change.index) return;
    frames.stepStarted();
    this.tileWait = 0;
    this.options.notify('step', active.change);
  }

  /**
   * Clears the caption when the next change is on another date.
   *
   * @param change - The change that ended.
   */
  private onStepEnd(change: ChangeInfo): void {
    const { frames, player } = this.parts;
    frames.redraw();
    if (player.next?.time !== change.time) this.options.notify('step', null);
  }

  /** Playback reached its end: the whole network in view. */
  private onPlaybackEnd(): void {
    this.options.notify('step', null);
    this.options.notify('end', undefined);
    this.fitNetwork(END_OVERVIEW_MS);
  }

  /**
   * Whether the playing change waits this frame for the map's tiles: as its camera move ends, where the
   * camera arrived is not drawn yet (a jump across the city, at street level, on a sharp screen), and
   * it has not waited `MAX_TILE_WAIT_SECONDS` already. The line then starts growing over streets, not
   * a blank that fills in as it goes.
   *
   * @param seconds - The time since the last frame.
   * @returns Whether to hold the change this frame.
   */
  private waitsForTiles(seconds: number): boolean {
    const { player } = this.parts;
    const active = player.active;
    if (!active || !player.playing) return false;
    const arriving = active.elapsed < active.preSeconds && active.elapsed + seconds * player.speed >= active.preSeconds;
    if (!arriving || this.tileWait >= MAX_TILE_WAIT_SECONDS || this.options.tilesLoaded()) return false;
    this.tileWait += seconds;
    return true;
  }

  /**
   * Sets the camera where its plan has it at the play's time and draws the frame; hides the ring of a
   * selected station the moment took off the map, and says so; follows the date with the overlay; and
   * reports the time.
   *
   * @param now - The frame time.
   * @param seconds - The time since the last frame.
   */
  private draw(now: number, seconds: number): void {
    const { frames, player } = this.parts;
    const { selectedStation, overlay: shown, boundary } = this.options.props();
    this.options.camera.show(player.seconds, now);
    const { revealed, selectionGone, refreshed } = frames.draw(now, selectedStation);
    // Another moment may draw a line in focus as another.
    if (refreshed) this.applyBackdrop();
    if (revealed !== null) this.options.notify('stepProgress', revealed);
    if (selectedStation && selectionGone !== this.selectionAway) {
      this.selectionAway = selectionGone;
      this.options.layers.stations.select(selectionGone ? null : selectedStation);
      if (selectionGone) this.options.notify('selectionGone', selectedStation);
    }
    // The overlay first, so the app hears of the new date with what the overlay came to on it.
    this.overlay.follow(shown, boundary, seconds);
    const time = frames.timeState();
    if (time) this.options.notify('time', time);
  }
}
