import type { Bounds, LngLat } from '@raillineage/core/geometry.types';
import { boundsOf, distanceKm } from '@raillineage/core/geometry.utils';
import type { StationId } from '@raillineage/schema/network.types';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { StepAnimation } from '../steps/animation.service';
import type { ChaseTarget } from '../steps/animation.types';
import { NO_COVER } from '../transitMap.constants';
import type { MapView, Padding, ViewMode } from '../transitMap.types';
import {
  CHASE_FLIGHT_MAX_MS,
  CHASE_FLIGHT_MS_PER_KM,
  CHASE_FLIGHT_PEAK_ZOOM,
  CLOSE_UP_ZOOM,
  EDGE_SLACK_PX,
  MIN_MOVE_MS,
  OVERVIEW_MAX_ZOOM,
  VIEW_3D_BEARING,
  VIEW_3D_ENTRY_ZOOM,
  VIEW_3D_PITCH,
  VIEW_TILT_MS,
  ZOOM_SLACK,
} from './camera.constants';
import type { CameraSettings, Chase } from './camera.types';
import { chaseStartOf, driftOf, followOf } from './camera.utils';

/**
 * Everything the main map's camera does: where it opens, the room panels take over the map's edges,
 * one-off moves, and playback. `follow` goes to every change, one after another, and frames just
 * the change, as close as it fits, down to street level (`CLOSE_UP_ZOOM`): a station, a renamed one,
 * a stretch closed for a spell; one already in view but framed elsewhere still has the camera go to it,
 * so a wide frame or a drift plays as the explorer does; `overview` frames the change with the network
 * already on the map, staying while it is in view;
 * `free` leaves the camera to the user. Seen in 3D, `follow` flies down to where a stretch ridden as a
 * train runs starts and then moves with it as it is drawn, frame by frame, as a drone following a new
 * line; any other change it frames as on the flat map, the view still tilted.
 */
export class CameraDirector {
  /** The map whose camera this moves. */
  private readonly map: MapLibreMap;
  /** How it is set: the map's props, read each time, never kept. */
  private readonly settings: () => CameraSettings;
  /** What the camera last tilted the map to: it tilts again when the settings' view differs. */
  private tilted: ViewMode = '2d';
  /** In 3D, where the camera looks from as it follows the change playing; `null` between changes. */
  private chase: Chase | null = null;
  /** Where the line it follows had grown to last frame: the line stands still when it has not moved since. */
  private lastFront: LngLat | null = null;
  /** In 3D, how fast the camera turns as it drifts, degrees a second; 0 while anything else moves it. */
  private driftSpeed = 0;

  public constructor(map: MapLibreMap, settings: () => CameraSettings) {
    this.map = map;
    this.settings = settings;
  }

  /** Where the map looks now: its centre and zoom. */
  public get view(): MapView {
    const { lng, lat } = this.map.getCenter();
    return { center: [lng, lat], zoom: this.map.getZoom() };
  }

  /**
   * How the map is seen, as the settings say.
   *
   * @returns Flat, or in 3D.
   */
  public get viewMode(): ViewMode {
    return this.settings().viewMode;
  }

  /** Room the app's panels take, kept clear when framing. */
  private get padding(): Padding {
    return this.settings().padding;
  }

  /** How the camera follows playback. */
  private get mode(): CameraSettings['camera'] {
    return this.settings().camera;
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
   * Lays the app's panels over the map's edges. The map's centre, where a station is flown to, moves
   * into the middle of the rest, and every frame keeps clear of them; what is drawn stays where it is,
   * so a panel slides over the map without moving it.
   *
   * @param cover - Pixels covered on each side.
   */
  public coverEdges(cover: Padding): void {
    const { clientWidth, clientHeight } = this.map.getContainer();
    const middle: [number, number] = [cover.left + (clientWidth - cover.left - cover.right) / 2, cover.top + (clientHeight - cover.top - cover.bottom) / 2];
    this.map.jumpTo({ center: this.map.unproject(middle), padding: cover });
  }

  /** Zooms in a step, about the centre. */
  public zoomIn(): void {
    this.map.zoomIn();
  }

  /** Zooms out a step, about the centre. */
  public zoomOut(): void {
    this.map.zoomOut();
  }

  /**
   * Moves the map to a view at once.
   *
   * @param view - The centre and zoom.
   */
  public jumpTo(view: MapView): void {
    this.map.jumpTo({ center: view.center, zoom: view.zoom });
  }

  /**
   * Tilts the map as the settings' view says, if it is not so already: into 3D, the camera tilts and
   * comes down to where the buildings stand, or, following a change as it grows, eases straight into
   * riding along it from where it has grown to; back, it lies flat and faces north, where it is.
   *
   * @param growing - Where the change playing has grown to, and which way it goes on; `null` when nothing grows.
   */
  public tilt(growing: ChaseTarget | null = null): void {
    const view = this.viewMode;
    if (view === this.tilted) return;
    this.tilted = view;
    this.chase = view === '3d' && this.mode === 'follow' && growing ? chaseStartOf(growing.center, growing.ahead, this.map.getBearing()) : null;
    if (view === '2d') this.map.easeTo({ pitch: 0, bearing: 0, duration: VIEW_TILT_MS });
    else if (this.chase)
      this.map.easeTo({ center: this.chase.center, bearing: this.chase.bearing, pitch: VIEW_3D_PITCH, zoom: CLOSE_UP_ZOOM, duration: VIEW_TILT_MS });
    else this.map.easeTo({ pitch: VIEW_3D_PITCH, bearing: VIEW_3D_BEARING, zoom: Math.max(this.map.getZoom(), VIEW_3D_ENTRY_ZOOM), duration: VIEW_TILT_MS });
  }

  /**
   * Flies to a point, at least so close, keeping the view's tilt: for a station picked.
   *
   * @param center - Where to.
   * @param minZoom - The farthest it stays.
   * @param durationMs - How long the move takes.
   */
  public flyTo(center: LngLat, minZoom: number, durationMs: number): void {
    this.map.easeTo({ center, zoom: Math.max(this.map.getZoom(), minZoom), ...this.viewTilt, duration: durationMs });
  }

  /**
   * Frames a step as it starts, if it needs framing: what it touches already in view, at about the
   * zoom it would be framed at, leaves the camera where it is.
   *
   * @param animation - The step's animation.
   * @param stationsOnMap - Stations already on the map, for `overview`.
   * @param coordOf - Where a station is.
   * @param durationMs - How long the move should take; it takes at least `MIN_MOVE_MS`.
   * @returns How long the move takes, ms; 0 when the camera stays.
   */
  public focusStep(animation: StepAnimation, stationsOnMap: Set<StationId>, coordOf: (station: StationId) => LngLat, durationMs: number): number {
    if (this.mode === 'free') return 0;
    const points = animation.cameraPoints();
    if (this.mode === 'overview') for (const station of stationsOnMap) points.push(coordOf(station));
    const bounds = boundsOf(points);
    if (!bounds) return 0;
    if (this.ridesAlong(animation)) return this.flyToStart(animation, bounds, Math.max(MIN_MOVE_MS, durationMs));
    const maxZoom = this.closestZoom;
    if (this.settled(points, bounds, maxZoom, animation.cameraRoom)) return 0;
    const moveMs = Math.max(MIN_MOVE_MS, durationMs);
    this.fit(bounds, maxZoom, moveMs, animation.cameraRoom);
    return moveMs;
  }

  /**
   * Frames a bounding box, whatever the mode, keeping the view's tilt: a fit made as the view changes
   * ends at its new tilt, never at the pitch the change had reached when the fit cut it short.
   *
   * @param bounds - What to frame.
   * @param maxZoom - The closest the camera may go.
   * @param durationMs - How long the move takes.
   * @param room - Room to keep clear beyond the app's padding, pixels: for names drawn beside what is framed.
   */
  public fit(bounds: Bounds, maxZoom: number, durationMs: number, room: Partial<Padding> = {}): void {
    this.map.fitBounds(bounds, { padding: this.paddingWith(room), maxZoom, ...this.viewTilt, duration: durationMs });
  }

  /**
   * The app's padding round what the camera frames, and room beyond it.
   *
   * @param room - Room to keep clear beyond the app's padding, pixels.
   * @returns The padding.
   */
  private paddingWith(room: Partial<Padding>): Padding {
    return {
      top: this.padding.top + (room.top ?? 0),
      right: this.padding.right + (room.right ?? 0),
      bottom: this.padding.bottom + (room.bottom ?? 0),
      left: this.padding.left + (room.left ?? 0),
    };
  }

  /** The view's tilt, which every move keeps: in 3D its pitch, facing as it does; flat, facing north. */
  private get viewTilt(): { pitch: number; bearing?: number } {
    return this.tilted === '3d' ? { pitch: VIEW_3D_PITCH } : { pitch: 0, bearing: 0 };
  }

  /**
   * In 3D, follows the change playing as it is drawn: called each frame with its growing tips. While
   * playback plays and the line stands still (grown and held, or none growing), it drifts instead, if
   * the settings say so: it turns slowly round what it looks at, easing in. Leaves the camera be on the
   * flat map, in another mode, while it is moving (flying to the change, or dragged), or with no tip.
   *
   * @param target - Where to look from, and which way, this frame; `null` when nothing grows.
   * @param seconds - The time since the last frame.
   * @param playing - Whether playback plays: paused, the camera never drifts.
   */
  public follow(target: ChaseTarget | null, seconds: number, playing: boolean): void {
    const front = target?.center ?? null;
    const still = front === null || (this.lastFront?.[0] === front[0] && this.lastFront[1] === front[1]);
    this.lastFront = front;
    if (this.viewMode !== '3d' || this.mode !== 'follow' || this.map.isMoving()) {
      this.driftSpeed = 0;
      return;
    }
    if (playing && still && this.settings().drift) {
      this.drift(seconds);
      return;
    }
    this.driftSpeed = 0;
    if (!this.chase || !target) return;
    this.chase = followOf(this.chase, target, seconds);
    this.map.jumpTo({ center: this.chase.center, bearing: this.chase.bearing });
  }

  /**
   * Turns the camera a frame further round what it looks at, as it drifts; the line it follows, when it
   * grows again, is faced from where the drift left it.
   *
   * @param seconds - The time since the last frame.
   */
  private drift(seconds: number): void {
    const drift = driftOf({ bearing: this.map.getBearing(), speed: this.driftSpeed }, seconds);
    this.driftSpeed = drift.speed;
    if (this.chase) this.chase = { ...this.chase, bearing: drift.bearing };
    this.map.jumpTo({ bearing: drift.bearing });
  }

  /**
   * Whether the camera comes down to street level for a change, to ride along it as it is drawn: in 3D,
   * following, a stretch ridden as a train runs (`StepAnimation.ridden`). Any other is framed as on the
   * flat map, the view still tilted.
   *
   * @param animation - The change's animation.
   * @returns Whether it flies down to where the change starts.
   */
  private ridesAlong(animation: StepAnimation): boolean {
    return this.viewMode === '3d' && this.mode === 'follow' && animation.ridden;
  }

  /**
   * In 3D, flies to where a change starts, close enough to see it drawn: up over the city, high enough
   * that it lies below as its streets' pattern (`CHASE_FLIGHT_PEAK_ZOOM`), the farther the longer, and
   * the faster playback goes the quicker, and down there. It faces as it did all the way, as a turn on top
   * of the flight swings the whole city round at once; it turns to face the change as it grows (`follow`).
   *
   * @param animation - The change's animation.
   * @param bounds - The box round it.
   * @param durationMs - The least the move takes.
   * @returns How long the move takes, ms.
   */
  private flyToStart(animation: StepAnimation, bounds: Bounds, durationMs: number): number {
    const [southWest, northEast] = bounds;
    const middle: LngLat = [(southWest[0] + northEast[0]) / 2, (southWest[1] + northEast[1]) / 2];
    this.chase = { center: animation.startPoint() ?? middle, bearing: this.map.getBearing() };
    const here = this.map.getCenter();
    const flightMs = Math.min(CHASE_FLIGHT_MAX_MS, distanceKm([here.lng, here.lat], this.chase.center) * CHASE_FLIGHT_MS_PER_KM);
    const duration = Math.max(durationMs, flightMs / this.settings().speed);
    this.map.flyTo({ center: this.chase.center, zoom: CLOSE_UP_ZOOM, minZoom: CHASE_FLIGHT_PEAK_ZOOM, pitch: VIEW_3D_PITCH, duration });
    return duration;
  }

  /**
   * Whether the camera already shows a change as its mode frames it, so it stays. Following, it is on the
   * change: at the very view it would frame it at, whatever else is in view, so it goes to every change
   * however wide the frame and wherever a drift has left it. In overview, the change in view, at about
   * the zoom it would be framed at, is enough: the network round it, framed with it, seldom moves.
   *
   * @param points - What the change touches, and in overview the stations on the map.
   * @param bounds - Their bounding box.
   * @param maxZoom - The closest a framing may go.
   * @param room - Room kept beside them, pixels.
   * @returns Whether to leave the camera be.
   */
  private settled(points: LngLat[], bounds: Bounds, maxZoom: number, room: Partial<Padding>): boolean {
    return this.mode === 'follow' ? this.framesAt(bounds, maxZoom, room) : this.frames(points, bounds, maxZoom, room);
  }

  /**
   * Whether the camera is where it would frame a box: its centre within a rounding of the framing's, at
   * about its zoom.
   *
   * @param bounds - The box.
   * @param maxZoom - The closest a framing may go.
   * @param room - Room kept beside it, pixels.
   * @returns Whether a fit would leave the camera where it is.
   */
  private framesAt(bounds: Bounds, maxZoom: number, room: Partial<Padding>): boolean {
    const framing = this.map.cameraForBounds(bounds, { padding: this.paddingWith(room), maxZoom });
    if (framing?.center === undefined || framing.zoom === undefined) return false;
    const there = this.map.project(framing.center);
    const here = this.map.project(this.view.center);
    return Math.hypot(there.x - here.x, there.y - here.y) <= EDGE_SLACK_PX && Math.abs(this.map.getZoom() - framing.zoom) < ZOOM_SLACK;
  }

  /**
   * Whether the camera already frames some points: each inside the view, clear of the panels over it and
   * of the room kept beside them, at about the zoom they would be framed at.
   *
   * @param points - The points.
   * @param bounds - Their bounding box.
   * @param maxZoom - The closest a framing may go.
   * @param room - Room kept beside them, pixels.
   * @returns Whether to leave the camera be.
   */
  private frames(points: LngLat[], bounds: Bounds, maxZoom: number, room: Partial<Padding>): boolean {
    const { clientWidth, clientHeight } = this.map.getContainer();
    // Clear of the app's panels over the map (its padding) as well as the room kept round a change.
    const cover = { ...NO_COVER, ...this.map.getPadding() };
    const padding = this.paddingWith(room);
    const [left, right, top, bottom] = [cover.left + padding.left, cover.right + padding.right, cover.top + padding.top, cover.bottom + padding.bottom];
    const inView = points.every(point => {
      const { x, y } = this.map.project(point);
      return x >= left - EDGE_SLACK_PX && x <= clientWidth - right + EDGE_SLACK_PX && y >= top - EDGE_SLACK_PX && y <= clientHeight - bottom + EDGE_SLACK_PX;
    });
    const framing = this.map.cameraForBounds(bounds, { padding, maxZoom });
    return inView && framing?.zoom !== undefined && Math.abs(this.map.getZoom() - framing.zoom) < ZOOM_SLACK;
  }

  /** The closest the camera may go to frame a change: street level following it, farther with the network round it. */
  private get closestZoom(): number {
    return this.mode === 'overview' ? OVERVIEW_MAX_ZOOM : CLOSE_UP_ZOOM;
  }
}
