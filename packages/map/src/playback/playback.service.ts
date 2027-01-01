import type { NetworkFacts } from '@raillineage/engine/facts.service';
import type { StationId } from '@raillineage/parser/network.types';
import { FrameRenderer } from '../layers/frame.service';
import { OverlayController } from '../overlay/controller.service';
import { CLOSE_UP_ZOOM } from '../planning/camera.constants';
import { CameraPlan } from '../planning/camera.service';
import type { Schedule } from '../planning/schedule.service';
import { SELECTED_STATION_ZOOM, SELECT_FLY_MS } from '../transitMap.constants';
import type { NetworkParts, PlaybackOptions } from './playback.types';
import { PlayPosition } from './position.service';

/**
 * The history played on the map, at the time the app's clock gives it (`MapProps.time`): each frame,
 * the play stood where that time is, the camera set where its plan has it then, and the moment drawn,
 * as the time has it, however the clock got there; each change's camera planned as the clock plays to
 * its start (`Schedule.reach`); given a playhead (a jump), the camera left where it is; another network
 * taken up at the time given with it, or the view or the panels over the map changed, with the change
 * playing carried across. The selected station's ring shows only while the moment has the station.
 * `TransitMap` runs it from its frame loop, commands and effects.
 */
export class Playback {
  /** The map's parts and what it reports to. */
  private readonly options: PlaybackOptions;
  /** The network drawn now, with where its play stands, its camera's plan and its frames: made again for another. */
  private parts: NetworkParts;
  /** A route, a reach or coverage over the network, whichever network it is: one for the map's life. */
  public readonly overlay: OverlayController;
  /** The selected station is off the map at the moment shown: its ring hidden until it is back. */
  private selectionAway = false;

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
      moment: () => this.parts.position.playhead,
      theme: () => props().theme,
      text: () => props().text,
      report: result => notify('overlay', result),
    });
  }

  /** The network drawn now. */
  public get facts(): NetworkFacts {
    return this.parts.facts;
  }

  /** Where the play stands, as last stood where the props have it: what the stations are named at. */
  public get position(): PlayPosition {
    return this.parts.position;
  }

  /** Where the camera is as the network drawn now plays: what the camera is set from each frame. */
  public get plan(): CameraPlan {
    return this.parts.plan;
  }

  /** When each change plays, as the props have it: their network's (taken up there and then, as a command's), seen as they see it. */
  public get schedule(): Schedule {
    return this.placed().schedule;
  }

  /**
   * One frame: the play stood where the props have it, then, once the map is ready, the moment drawn.
   *
   * @param now - The frame time.
   * @param ready - Whether the map's layers are installed.
   */
  public frame(now: number, ready: boolean): void {
    this.placed();
    if (ready) this.draw(now);
  }

  /**
   * The `time` prop changed. A playhead is a jump in time (a seek, a year on, a change picked): the
   * camera stays where it is, the plan let go, until the next change takes it. Seconds are the clock
   * playing on, or a skip to the next change, which keep the camera the plan's. What it shows is the
   * time's, drawn next frame.
   */
  public showTime(): void {
    if (typeof this.options.props().time !== 'number') this.parts.plan.release();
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

  /** The `facts` prop changed: draws the network it gives on the same map, at the time given with it, the camera where it is, its overlay worked out on it. */
  public showNetwork(): void {
    if (this.parts.facts === this.options.props().facts) return;
    this.partsNow();
    this.drawOverlay();
  }

  /**
   * The `viewMode` prop changed. Into 3D the buildings and the trains rise and the camera comes down to them; back, it
   * lies flat and faces north. The change playing goes on as now seen, from as far as it had got, its
   * camera planned again from there (`CameraDirector.turn`): still on its way to it, the camera frames it
   * as now seen, and the change waits for it; in 3D the camera rides along it from where it has grown to.
   */
  public showView(): void {
    this.options.layers.stand(this.options.props().viewMode === '3d');
    const position = this.placed();
    this.retimed(this.options.camera.turn(position.step, position.seconds));
  }

  /**
   * The `cover` prop changed: the panels over the map's edges moved, what is drawn staying where it is,
   * and a camera following playback goes on from there, the change playing framed in the room they leave
   * (`CameraDirector.cover`).
   */
  public showCover(): void {
    const position = this.placed();
    this.retimed(this.options.camera.cover(this.options.props().cover, position.step, position.seconds));
  }

  /** Draws the network again next frame: the theme or the words changed. */
  public redraw(): void {
    this.parts.frames.redraw();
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
   * Where the play stands as the props have it: their network's, at their time, seen as they see it.
   *
   * @returns The position.
   */
  private placed(): PlayPosition {
    const { position } = this.partsNow();
    position.stand(this.options.props());
    return position;
  }

  /**
   * What a network is drawn with: where its play stands, at the time the props give with it; its
   * camera's plan, each change planned as a clock plays to it (`CameraDirector.plannerOf`); and its
   * frames, on the map's own layers.
   *
   * @param facts - The network.
   * @returns Its parts.
   */
  private partsFor(facts: NetworkFacts): NetworkParts {
    const { props, layers, minimap, camera } = this.options;
    const plan = new CameraPlan(facts);
    const position = new PlayPosition(facts, camera.plannerOf(plan), props());
    const frames = new FrameRenderer({
      facts,
      position,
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
    return { facts, position, plan, frames };
  }

  /**
   * The change playing has its camera planned again: it waits for the camera's move as now planned.
   *
   * @param leadIn - Its lead-in, from its start; `null` where it keeps its own.
   */
  private retimed(leadIn: number | null): void {
    if (leadIn !== null) this.parts.position.retimeLeadIn(leadIn);
  }

  /**
   * Sets the camera where its plan has it at the play's time and draws the frame, the buildings as far
   * through a fade as the frames' clock has them; hides the ring of a selected station the moment took
   * off the map, and says so; and follows the date with the overlay.
   *
   * @param now - The frame time.
   */
  private draw(now: number): void {
    const { frames, position } = this.parts;
    const { selectedStation, overlay: shown, boundary } = this.options.props();
    this.options.camera.show(position.seconds, now);
    this.options.layers.buildings.draw(now);
    const { revealed, selectionGone, refreshed } = frames.draw(now, selectedStation);
    // Another moment may draw a line in focus as another.
    if (refreshed) this.applyBackdrop();
    if (revealed !== null) this.options.notify('stepProgress', revealed);
    if (selectedStation && selectionGone !== this.selectionAway) {
      this.selectionAway = selectionGone;
      this.options.layers.stations.select(selectionGone ? null : selectedStation);
      if (selectionGone) this.options.notify('selectionGone', selectedStation);
    }
    this.overlay.follow(shown, boundary, now);
  }
}
