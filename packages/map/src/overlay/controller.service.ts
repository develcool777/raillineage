import type { FactsAt } from '@raillineage/engine/moment.service';
import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { StationId } from '@raillineage/parser/network.types';
import { boundsOf } from '@raillineage/utils/geometry.utils';
import type { PointFeature, ReachStopProperties, RouteFeature } from '../layers/snapshot.types';
import { OPENING_MAX_ZOOM } from '../planning/camera.constants';
import { toHundredth } from '../support/drawing.utils';
import { FrameSpan } from '../support/frameSpan.service';
import { ROUTE_NAME_ROOM, SELECTED_STATION_ZOOM, SELECT_FLY_MS } from '../transitMap.constants';
import type { FilmTime, OverlayRequest, OverlayResult } from '../transitMap.types';
import type { CoverageShading, OverlayDrawing, OverlayParts } from './controller.types';
import { coverageDrawing, coverageMotionAt, coverageSettled, reachStops, reachTrack, routeStops, routeTrack } from './overlay.utils';

/**
 * What is drawn over the network: a route, a reach or the city's coverage, as the props ask. Works it
 * out at the moment shown, draws it (clearing the others), frames it when it is of something new, and
 * reports what it came to; again whenever the moment moves on, the theme, the outline or the network
 * changes. Coverage comes in as it opens, on the frames' clock, as long since the frame that first drew
 * it (`coverageMotionAt`), paused or playing: it fades in, and what it gains, asked for, spreads over it
 * after a moment. There is one for the map's life, as there is one camera: what it last framed outlasts a
 * network, and the same overlay on another is left where it is. In a film, the camera is the film's, and
 * coverage has come in as long since the shot that first showed it as it is (`sinceShown`).
 */
export class OverlayController {
  /** The layers, the camera, and where the network's facts, the moment, the theme and the words are read. */
  private readonly parts: OverlayParts;
  /** The cursor it was last worked out at: it is worked out again when the moment moves on. */
  private drawnAt = -1;
  /** What the overlay the camera last framed was of: a new one is framed, the same one left be. */
  private framed: string | null = null;
  /** The outline it was last drawn with: a new one frames coverage again. */
  private boundary: CityBoundary | null = null;
  /** The network is a backdrop behind what is drawn: a route or a reach. */
  private overNetwork = false;
  /** The coverage drawn, as worked out at the moment shown; `null` for none. */
  private shading: CoverageShading | null = null;
  /** How long the coverage drawn has been open, on the frames' clock, from the first frame that drew it. */
  private opened = new FrameSpan();
  /** How long it had been open at the last frame, seconds: as far as it has come in. */
  private coverageSeconds = 0;
  /** How far what it gains had spread when it was last painted; -1 for not yet painted. */
  private paintedSpread = -1;

  public constructor(parts: OverlayParts) {
    this.parts = parts;
  }

  /** Whether the network is a backdrop behind the overlay: a route or a reach is drawn. */
  public get backdrop(): boolean {
    return this.overNetwork;
  }

  /** Whether the coverage drawn is still coming in, so the next frame paints it otherwise. */
  public get comingIn(): boolean {
    return this.shading !== null && !coverageSettled(this.coverageSeconds, this.shading.gained !== null);
  }

  /**
   * Works out the overlay at the moment shown, draws it, frames a new one and reports it.
   *
   * @param request - What the props ask for.
   * @param boundary - The city's outline, for coverage.
   */
  public draw(request: OverlayRequest | null, boundary: CityBoundary | null): void {
    const { route: routeLayer, reach: reachLayer } = this.parts;
    const moment = this.parts.moment();
    const theme = this.parts.theme();
    this.drawnAt = moment.cursor;
    if (boundary !== this.boundary && request?.kind === 'coverage') this.framed = null;
    this.boundary = boundary;
    const facts = this.parts.facts();
    const then = facts.asOf(moment);
    const drawing = this.workOut(request, boundary, then);

    const { text } = this.parts;
    const names = (station: StationId) => text().names(then.names(station));
    const { route, reach, coverage } = drawing;
    const routeLine = routeTrack(facts, route, theme);
    const reachStations = reachStops(facts, names, reach, text().reached);
    this.overNetwork = routeLine.length > 0 || reachStations.length > 0;
    routeLayer.update(routeLine, routeStops(facts, names, route, theme));
    reachLayer.update(reachTrack(facts, reach), reachStations);
    this.shade(request, coverage, moment.cursor);
    this.frame(request, drawing, routeLine, reachStations);
    this.parts.report(this.resultOf(request, drawing, moment.cursor));
  }

  /**
   * Draws the overlay again if the moment moved on since it was drawn, or the coverage drawn as far as it
   * has come in at a frame: called each frame.
   *
   * @param request - What the props ask for.
   * @param boundary - The city's outline.
   * @param now - The frame's time, ms on the frames' clock.
   */
  public follow(request: OverlayRequest | null, boundary: CityBoundary | null, now: number): void {
    const coming = this.comingIn;
    if (this.shading) this.coverageSeconds = this.shownFor(this.shading.subject, now);
    if (request && this.parts.moment().cursor !== this.drawnAt) this.draw(request, boundary);
    // A film's has come in as far as its time has it, later or earlier.
    else if (coming || this.parts.filmed()) this.paintCoverage();
  }

  /**
   * How long coverage of something has shown at a frame, seconds: on the frames' clock, from the first
   * frame that drew it; in a film, since the shot that first showed it (`sinceShown`).
   *
   * @param subject - What it is of (`overlaySubjectOf`).
   * @param now - The frame's time, ms on the frames' clock; `null` as it is drawn, before its first frame.
   * @returns Seconds.
   */
  private shownFor(subject: string | null, now: number | null): number {
    const filmed = this.parts.filmed();
    if (filmed) return sinceShown(filmed, subject);
    return now === null ? 0 : this.opened.elapsed(now) / 1000;
  }

  /**
   * Works out the coverage to draw at a moment and paints it: one of something new comes in afresh.
   *
   * @param request - What the props ask for.
   * @param coverage - The coverage it came to; `null` for none.
   * @param cursor - The cursor shown.
   */
  private shade(request: OverlayRequest | null, coverage: OverlayDrawing['coverage'], cursor: number): void {
    const subject = overlaySubjectOf(request);
    if (coverage && this.shading?.subject !== subject) {
      this.opened = new FrameSpan();
      this.coverageSeconds = this.shownFor(subject, null);
    }
    this.shading = coverage && { subject, metres: coverage.metres, boundary: coverage.measure.boundary, ...this.cellsOf(coverage, cursor) };
    this.paintedSpread = -1;
    this.paintCoverage();
  }

  /**
   * The city cell by cell at a moment, and what it gains if asked: on the coverage of the network its plan
   * is laid on (`Playheads.laid`; the moment's, if earlier), what the plan gains by the moment, as its
   * card counts what it adds.
   *
   * @param coverage - The coverage asked for.
   * @param cursor - The cursor shown.
   * @returns The cells, and what is gained.
   */
  private cellsOf(coverage: NonNullable<OverlayDrawing['coverage']>, cursor: number): Pick<CoverageShading, 'cells' | 'gained'> {
    const { measure, metres, gain } = coverage;
    if (!gain) return { cells: measure.cells(cursor, metres), gained: null };
    const { before, gained } = measure.gain(Math.min(this.parts.facts().playheads.laid().cursor, cursor), cursor, metres);
    return { cells: before, gained };
  }

  /** Paints the coverage drawn as far as it has come in: as strongly as it shows, and what it gains as far as it has spread. */
  private paintCoverage(): void {
    const { coverage: layer } = this.parts;
    const shading = this.shading;
    if (!shading) {
      layer.update(null);
      return;
    }
    const { opacity, spread } = coverageMotionAt(this.coverageSeconds, shading.gained !== null);
    layer.fade(opacity);
    const reached = toHundredth(spread);
    if (reached === this.paintedSpread) return;
    this.paintedSpread = reached;
    layer.update(coverageDrawing(shading.cells, shading.boundary, shading.gained && { gained: shading.gained, reached: reached * shading.metres }));
  }

  /**
   * What the overlay asked for comes to at a moment.
   *
   * @param request - What the props ask for.
   * @param boundary - The city's outline, for coverage.
   * @param then - The network at the moment shown.
   * @returns The routes, the one shown, the reach and the coverage.
   */
  private workOut(request: OverlayRequest | null, boundary: CityBoundary | null, then: FactsAt): OverlayDrawing {
    const facts = this.parts.facts();
    const routes = request?.kind === 'route' ? then.routes(request.from, request.to) : [];
    // The option asked for, or the last there is on this date.
    const shown = request?.kind === 'route' && routes.length > 0 ? Math.min(request.option, routes.length - 1) : null;
    return {
      routes,
      shown,
      route: shown === null ? null : (routes[shown] ?? null),
      reach: request?.kind === 'reach' ? then.reach(request.from) : null,
      // Coverage is measured within the distance asked for, once the outline is in.
      coverage: request?.kind === 'coverage' && boundary ? { measure: facts.coverage(boundary), metres: request.metres, gain: request.gain === true } : null,
    };
  }

  /**
   * Frames the overlay drawn when it is of something new; the same one is left be, and a film's camera
   * is the film's.
   *
   * @param request - What the props ask for.
   * @param drawing - What it came to.
   * @param routeLine - The route's track as drawn.
   * @param reachStations - The stations the reach gets to, as drawn.
   */
  private frame(request: OverlayRequest | null, drawing: OverlayDrawing, routeLine: RouteFeature[], reachStations: PointFeature<ReachStopProperties>[]): void {
    const subject = overlaySubjectOf(request);
    if (subject === this.framed || this.parts.filmed()) return;
    const { route, reach, coverage } = drawing;
    const { camera } = this.parts;
    // A route keeps room for its names; coverage frames the whole city, as a reach frames what it gets to.
    const routeBounds = route && boundsOf(routeLine.flatMap(feature => feature.geometry.coordinates));
    const reachBounds = reach && boundsOf(reachStations.map(stop => stop.geometry.coordinates));
    if (routeBounds) camera.fit(routeBounds, SELECTED_STATION_ZOOM, SELECT_FLY_MS, ROUTE_NAME_ROOM);
    else if (reachBounds) camera.fit(reachBounds, SELECTED_STATION_ZOOM, SELECT_FLY_MS);
    else if (coverage) camera.fit(coverage.measure.bounds, OPENING_MAX_ZOOM, SELECT_FLY_MS);
    // Framed once there is something to frame: coverage waits for the outline, a route for the date to have one.
    if (route || reach || coverage || !request) this.framed = subject;
  }

  /**
   * What the overlay came to, as it is reported.
   *
   * @param request - What the props ask for.
   * @param drawing - What it came to.
   * @param cursor - The cursor shown, for coverage's figures.
   * @returns The result; `null` for no overlay.
   */
  private resultOf(request: OverlayRequest | null, drawing: OverlayDrawing, cursor: number): OverlayResult | null {
    switch (request?.kind) {
      case 'route': {
        return { kind: 'route', routes: drawing.routes, shown: drawing.shown };
      }
      case 'reach': {
        return { kind: 'reach', reach: drawing.reach };
      }
      case 'coverage': {
        return { kind: 'coverage', coverage: drawing.coverage?.measure.info(cursor, drawing.coverage.metres) ?? null };
      }
      default: {
        return null;
      }
    }
  }
}

/**
 * What an overlay is of, for the camera: it frames an overlay when this changes (new ends, another way
 * between them, a new start, coverage opened, with what it gains or without), and leaves the view be as the date, the theme or
 * coverage's distance changes it.
 *
 * @param request - The overlay asked for, or `null`.
 * @returns Its subject, or `null` for none.
 */
export const overlaySubjectOf = (request: OverlayRequest | null): string | null => {
  if (!request) return null;
  if (request.kind === 'route') return `route|${request.from}|${request.to}|${request.option}`;
  if (request.kind === 'reach') return `reach|${request.from}`;
  return request.gain ? 'coverage|gain' : 'coverage';
};

/**
 * How long an overlay has shown at a time of a film: since the first of the shots up to then that show
 * what it is of (`overlaySubjectOf`), one after another, as it opened there and has come in since.
 *
 * @param filmed - The film, at its time.
 * @param subject - What the overlay is of.
 * @returns Seconds.
 */
const sinceShown = ({ film, seconds }: FilmTime, subject: string | null): number => {
  let first = film.indexAt(seconds);
  while (first > 0 && overlaySubjectOf(film.shots[first - 1]?.overlay ?? null) === subject) first -= 1;
  return seconds - film.startOf(first);
};
