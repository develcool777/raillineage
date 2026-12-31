import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { NO_COVER, VIEW_TILT_MS, ZOOM_STEP_MS } from '../planning/camera.constants';
import type { CameraPlan } from '../planning/camera.service';
import type { CameraMove, CameraPose, CameraSetup, PlannedStep, StepPlanner } from '../planning/camera.types';
import { approachOf, fittingOf, paddingWith, seenAs } from '../planning/camera.utils';
import { easeOf } from '../planning/flight.utils';
import { FrameSpan } from '../support/frameSpan.service';
import type { MapView, Padding } from '../transitMap.types';
import type { CameraSettings, Transition } from './camera.types';
import { samePose } from './camera.utils';

/**
 * The main map's camera: where it opens, the room the panels over its edges take, and, each frame,
 * where it is. While it is its plan's (`CameraPlan`, the network played's: `NetworkParts.plan`), it is
 * set where the plan has it at the play's time, at once (`jumpTo`: MapLibre animates nothing of it), so
 * a paused play holds it, a skip cuts to the change it goes to, and a recorder's clock moves it frame by
 * frame; each change is planned as it starts, from where the plan has the camera, or from where it is
 * once anything else moved it. A command's move (a fit, a station come close to, a step in or out) and
 * a turn of the view take real time, on the frames' clock; a turn joins the plan as it moves on. A
 * person's hand on the map takes the camera, a command or a jump in time (a playhead given as the map's
 * `time`) lets the plan go, and the camera stays where it is left, never fought, until a change takes
 * it from there. A film given (`MapProps.film`) has the camera: it is set where the film has it each
 * frame, and nothing else moves it.
 */
export class CameraDirector {
  /** The map whose camera this moves. */
  private readonly map: MapLibreMap;
  /** How it is set: the map's props, read each time, never kept. */
  private readonly settings: () => CameraSettings;
  /** Says where the map looks once the camera comes to rest. */
  private readonly rested: (view: MapView) => void;
  /** Where the camera is as the network played plays, read each time: its parts' (`NetworkParts.plan`), another network's another. */
  private readonly plan: () => CameraPlan;
  /** A move of its own under way, in real time; `null` for none. */
  private transition: Transition | null = null;
  /** Where it last set the camera; `null` once a hand moved it. */
  private last: CameraPose | null = null;
  /** It moved the camera since it last said where it rests. */
  private moved = false;

  /**
   * @param map - The map whose camera it moves.
   * @param settings - The map's props, read each time.
   * @param rested - Told where the map looks each time the camera comes to rest: from a move of its own, the plan's, or a hand's.
   * @param plan - The camera's plan for the network played, read each time.
   */
  public constructor(map: MapLibreMap, settings: () => CameraSettings, rested: (view: MapView) => void, plan: () => CameraPlan) {
    this.map = map;
    this.settings = settings;
    this.rested = rested;
    this.plan = plan;
    // A hand's move, its glide after it too, carries the hand's event: the camera's own moves none.
    map.on('moveend', event => {
      if (event.originalEvent) rested(this.view);
    });
  }

  /** Where the map looks now: its centre and zoom. */
  public get view(): MapView {
    const { lng, lat } = this.map.getCenter();
    return { center: [lng, lat], zoom: this.map.getZoom() };
  }

  /** Whether a move of its own is under way, in real time: a command's, or a turn of the view. The plan's moves are the play's, on its clock. */
  public get moving(): boolean {
    return this.transition !== null;
  }

  /** Where the camera is now. */
  private get pose(): CameraPose {
    return { ...this.view, bearing: this.map.getBearing(), pitch: this.map.getPitch() };
  }

  /** How the camera is set: the props, and the map's frame, the panels over it as its padding. */
  private get setup(): CameraSetup {
    const { viewMode, camera, drift, speed, padding } = this.settings();
    const { clientWidth, clientHeight } = this.map.getContainer();
    return { viewMode, camera, drift, speed, padding, frame: { width: clientWidth, height: clientHeight, cover: { ...NO_COVER, ...this.map.getPadding() } } };
  }

  /**
   * Settles the map as it opens, under the panels over its edges. A linked view's centre was the middle
   * of what the cover left; a fitted opening already keeps clear of them.
   *
   * @param linked - The view linked to, if any.
   * @param cover - Pixels covered on each side.
   */
  public open(linked: MapView | undefined, cover: Padding): void {
    if (linked) this.map.setPadding(cover);
    else this.coverEdges(cover);
  }

  /**
   * The panels over the map's edges moved (the `cover` prop): what is drawn stays where it is
   * (`coverEdges`), and a camera following playback goes on from there, in what they leave.
   *
   * @param cover - Pixels covered on each side.
   * @param step - The step playing, as the camera plans it; `null` between steps.
   * @param seconds - The play's time, seconds at 1×.
   * @returns The step's lead-in, from its start, as planned again; `null` where it keeps its own.
   */
  public cover(cover: Padding, step: PlannedStep | null, seconds: number): number | null {
    this.coverEdges(cover);
    this.moved = true;
    const plan = this.plan();
    return plan.following ? this.replan(plan, step, seconds, this.pose) : null;
  }

  /**
   * The view turned (the `viewMode` prop): into 3D the camera tilts and comes down to where the
   * buildings stand; back, it lies flat and faces north (`seenAs`), over `VIEW_TILT_MS`. Following
   * playback, the plan goes on from there, as now seen: a change the camera is on its way to is framed
   * again, one ridden in 3D is ridden on from where it has grown to, and the camera joins the plan as it
   * tilts. Else it tilts where it is, or a move of its own under way ends as now seen; seen so already,
   * it stays.
   *
   * @param step - The step playing, as the camera plans it; `null` between steps.
   * @param seconds - The play's time, seconds at 1×, as now seen.
   * @returns The step's lead-in, from its start, as planned again; `null` where it keeps its own.
   */
  public turn(step: PlannedStep | null, seconds: number): number | null {
    const { viewMode } = this.settings();
    const { pose, transition } = this;
    const plan = this.plan();
    if (plan.following) return this.replan(plan, step, seconds, seenAs(pose, viewMode));
    const to = seenAs(transition?.to ?? pose, viewMode);
    if (!transition && samePose(to, pose)) return null;
    this.transition = { from: pose, to, move: easeOf(pose, to), ms: VIEW_TILT_MS, span: new FrameSpan() };
    return null;
  }

  /**
   * What plans each change's camera in a network's play as a clock plays to its start (`Schedule.reach`):
   * the plan shoots it from where it has the camera, or from where the camera is while it is not the
   * plan's (`CameraPlan.shoot`), so the camera stays where it is until the play gets to a change it moves
   * to. Once the plan has the camera, a move of its own stops where it is, and a turn of the view joining
   * the plan goes on joining it.
   *
   * @param plan - The camera's plan for the play.
   * @returns The network's schedule's `StepPlanner`.
   */
  public plannerOf(plan: CameraPlan): StepPlanner {
    return step => {
      const leadIn = plan.shoot(step, step.start, this.pose, this.setup);
      if (plan.following && this.transition?.move) this.transition = null;
      return leadIn;
    };
  }

  /**
   * Sets the camera for a frame: where a film has it, given one; else on a move of its own while one is
   * under way; else where the plan has it at the play's time, while it is the plan's; else it stays. A
   * hand moving the map has the camera but for a film's: it is left be, and stays the hand's, which says
   * itself where it comes to rest (its `moveend`). Says where the map looks once the camera comes to rest
   * from a move of its own, the plan's or the film's.
   *
   * @param seconds - The play's time, seconds at 1×.
   * @param now - The frame's time, ms: what a move of its own runs on.
   * @param filmed - Where a film has the camera at its time (`Film.poseAt`); `null` for no film.
   */
  public show(seconds: number, now: number, filmed: CameraPose | null): void {
    if (filmed) this.transition = null;
    else if (this.map.isMoving()) {
      this.plan().release();
      this.transition = null;
      this.last = null;
      this.moved = false;
      return;
    }
    const pose = filmed ?? this.poseFor(seconds, now);
    if (pose && !(this.last && samePose(pose, this.last))) {
      this.set(pose);
      return;
    }
    if (!this.moved) return;
    this.moved = false;
    this.rested(this.view);
  }

  /**
   * Lays the app's panels over the map's edges. The map's centre, where a station is flown to, moves
   * into the middle of the rest, and every frame keeps clear of them; what is drawn stays where it is,
   * so a panel slides over the map without moving it.
   *
   * @param cover - Pixels covered on each side.
   */
  private coverEdges(cover: Padding): void {
    const { clientWidth, clientHeight } = this.map.getContainer();
    const middle: [number, number] = [cover.left + (clientWidth - cover.left - cover.right) / 2, cover.top + (clientHeight - cover.top - cover.bottom) / 2];
    this.map.jumpTo({ center: this.map.unproject(middle), padding: cover });
  }

  /** Zooms in a step, about the centre. */
  public zoomIn(): void {
    const { pose } = this;
    this.takeTo(easeOf(pose, { ...pose, zoom: pose.zoom + 1 }), ZOOM_STEP_MS);
  }

  /** Zooms out a step, about the centre. */
  public zoomOut(): void {
    const { pose } = this;
    this.takeTo(easeOf(pose, { ...pose, zoom: pose.zoom - 1 }), ZOOM_STEP_MS);
  }

  /**
   * Moves the map to a view at once, facing and tilted as it is.
   *
   * @param view - The centre and zoom.
   */
  public jumpTo(view: MapView): void {
    const to = { ...this.pose, ...view };
    this.takeTo(() => to, 0);
  }

  /**
   * Comes to a point, at least so close, keeping the view's tilt (`tiltOf`): for a station picked, or
   * come down to.
   *
   * @param center - Where to.
   * @param minZoom - The farthest it stays.
   * @param durationMs - How long the move takes; 0 for at once.
   */
  public easeTo(center: LngLat, minZoom: number, durationMs: number): void {
    this.takeTo(approachOf(this.pose, center, minZoom, this.settings().viewMode), durationMs);
  }

  /**
   * Frames a bounding box, whatever the mode, keeping the view's tilt (`tiltOf`): as close as puts it
   * inside the room the panels and the padding leave, up to `maxZoom`, in a flight there.
   *
   * @param bounds - What to frame.
   * @param maxZoom - The closest the camera may go.
   * @param durationMs - How long the move takes; 0 for at once.
   * @param room - Room to keep clear beyond the app's padding, pixels: for names drawn beside what is framed.
   */
  public fit(bounds: Bounds, maxZoom: number, durationMs: number, room: Partial<Padding> = {}): void {
    const { setup } = this;
    const flight = fittingOf(this.pose, bounds, { ...setup, padding: paddingWith(setup.padding, room) }, maxZoom);
    if (flight) this.takeTo(flight, durationMs);
  }

  /**
   * Takes the camera on a move of its own, leaving the plan: over a time, or at once.
   *
   * @param move - The move.
   * @param durationMs - How long it takes; 0 for at once.
   */
  private takeTo(move: CameraMove, durationMs: number): void {
    this.plan().release();
    const to = move(1);
    this.transition = durationMs > 0 ? { from: this.pose, to, move, ms: durationMs, span: new FrameSpan() } : null;
    if (durationMs <= 0) this.set(to);
  }

  /**
   * Plans the change playing again from now, from where the camera is as now framed, the plan the
   * camera's on from there, and has the camera join it over `VIEW_TILT_MS`.
   *
   * @param plan - The camera's plan.
   * @param step - The step playing; `null` between steps.
   * @param seconds - The play's time, seconds at 1×.
   * @param from - Where the camera is, as now framed.
   * @returns The step's lead-in, from its start, as planned again; `null` between steps.
   */
  private replan(plan: CameraPlan, step: PlannedStep | null, seconds: number, from: CameraPose): number | null {
    const { setup } = this;
    plan.hold(seconds, from, setup);
    const leadIn = step && plan.shoot(step, seconds, from, setup);
    this.transition = { from: this.pose, to: plan.poseAt(seconds) ?? from, move: null, ms: VIEW_TILT_MS, span: new FrameSpan() };
    return leadIn;
  }

  /**
   * Where the camera is this frame: on a move of its own, else where the plan has it while it is the plan's.
   *
   * @param seconds - The play's time, seconds at 1×.
   * @param now - The frame's time, ms.
   * @returns The pose; `null` to leave it be.
   */
  private poseFor(seconds: number, now: number): CameraPose | null {
    const { transition } = this;
    if (!transition) return this.plan().poseAt(seconds);
    const share = transition.span.elapsed(now) / transition.ms;
    // Joining the plan, it ends where the plan has the camera by then.
    if (!transition.move) transition.to = this.plan().poseAt(seconds) ?? transition.to;
    if (share < 1) return (transition.move ?? easeOf(transition.from, transition.to))(share);
    this.transition = null;
    return transition.to;
  }

  /**
   * Sets the camera at a pose, at once.
   *
   * @param pose - Where.
   */
  private set(pose: CameraPose): void {
    this.map.jumpTo({ center: pose.center, zoom: pose.zoom, bearing: pose.bearing, pitch: pose.pitch });
    this.last = pose;
    this.moved = true;
  }
}
