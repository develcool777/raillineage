import type { CityBoundary } from '@raillineage/parser/boundary.types';
import type { City } from '@raillineage/parser/city.types';
import { isLineIn, isPlanIn, isStationIn } from '@raillineage/parser/ids.utils';
import type { LineId, PlanId, SegmentId, StationId } from '@raillineage/parser/network.types';
import { entriesOf } from '@raillineage/utils/collection.utils';
import { todayTimestamp, yearOf } from '@raillineage/utils/date.utils';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import { CoverageMeasure } from '../coverage/coverage.service.ts';
import { changeOf } from '../engine/changes.utils.ts';
import { ENGINE } from '../engine/engine.constants.ts';
import type { NetworkEngine } from '../engine/engine.service';
import type { Step } from '../engine/engine.types';
import { busiestDecade, networkAt, networkHistory, openingsByDecade } from '../engine/history.utils.ts';
import type { NetworkIndex } from '../engine/index.service';
import { namesOf } from '../engine/names.utils.ts';
import { Playheads } from '../engine/playheads.service.ts';
import { stationOpenings, stationStatusAt } from '../engine/stationStatus.utils.ts';
import type { Timeline } from '../engine/timeline.service';
import { RouteFinder } from '../route/finder.service.ts';
import type { ChangeOnMap } from './changeOnMap.types';
import { changeOnMapOf } from './changeOnMap.utils.ts';
import { CityEngine } from './city.service.ts';
import { SCENES_KEPT } from './facts.constants.ts';
import type {
  ChangeInfo,
  HistorySpan,
  LineColor,
  LineInfo,
  Names,
  NetworkFactsOptions,
  NetworkGrowth,
  Playhead,
  NetworkChoice,
  NetworkSketch,
  NetworkSummary,
  PlanInfo,
  YearStats,
} from './facts.types';
import { lineInfoOf, planFacts, sketchOf, summaryOf } from './facts.utils.ts';
import type { SegmentTrack } from './geometry.types';
import { FactsAt } from './moment.service.ts';
import type { MomentSource } from './moment.types';
import type { ShownCity } from './networks.types';
import { firstPlanOf, isPlanOnly, linesNamed, networkChoicesOf } from './networks.utils.ts';
import type { Scene, SceneMoment } from './scene.types';
import { sceneAt } from './scene.utils.ts';

/**
 * A city's network, its history and its plans, and every fact about them: what it is and was on any
 * date, what a plan would add, how it sums up. Pure: no map, no clock. Made for a moment as it shows
 * the city (`NetworkFacts.create`: a plan built on it or none, its lines hidden, its day), and asked of
 * the city's one engine (`CityEngine`), which makes each way of showing it once and shares it, whoever
 * asks: the map, the app, the data commands and the tests. Nothing else works a fact out. A line's
 * colour comes in both themes (`LineColor`): what shows it picks one.
 */
export class NetworkFacts {
  /** The plan built on the network, if one was asked for. */
  public readonly plan: PlanId | null;
  /** The lines hidden, in the network's order: as if they were not there. */
  public readonly hidden: LineId[];
  /** Whether the network was never built: it has only its plans. */
  public readonly planOnly: boolean;
  /** The credit a map of the network owes for its data, as the city gives it. */
  public readonly attribution: string;
  /** The raw network through time, which every answer comes from: the engine's own (`engineOf`), never one of its answers. */
  public readonly [ENGINE]: NetworkEngine;
  /** The timeline's first date, its end (today, or a dated step after it) and today, as timestamps. A plan's changes play at `end`. */
  public readonly range: { start: number; end: number; today: number };
  /** Where in its history the map can be: on a day, after or before a change, today, at the end; and the rules of it, what the player seeks and runs its clock to. */
  public readonly playheads: Playheads;
  /**
   * The network's extent: the box round its track as shown, its plan's included, by the rule all
   * track is framed by (`NetworkIndex.extentOf`); `null` for one with none, never built and no plan
   * built on it. What the map frames the whole network at, and a thumbnail of it.
   */
  public readonly extent: Bounds | null;
  /** The network, indexed. */
  private readonly index: NetworkIndex;
  /** Its history as steps. */
  private readonly timeline: Timeline;
  /** What the answers at a moment draw on. */
  private readonly moments: MomentSource;
  /** The year the history runs to. */
  private readonly thisYear: number;
  /** The network year by year, worked out the first time it is asked for: it does not change. */
  private history: YearStats[] | null = null;
  /** The day each station opened, worked out the first time it is asked for: it does not change. */
  private openings: Map<StationId, number> | null = null;
  /** Each outline's coverage, measured the first time it is asked for. */
  private readonly coverages = new WeakMap<CityBoundary, CoverageMeasure>();
  /** The scenes last asked for, by moment, the oldest first (`SCENES_KEPT`). */
  private readonly scenes = new Map<string, Scene>();
  /** The city as shown, its plans unbuilt, and the years its lines are out. */
  private readonly shown: ShownCity;
  /** The city as stored, every line in it. */
  private readonly stored: City;
  /** The city's one engine, which makes each way of showing it once: what these facts are asked of. */
  private readonly owner: CityEngine;

  /**
   * @param owner - The city's engine.
   * @param hidden - The lines hidden, in the city's order.
   * @param plan - A plan built on it, or none.
   * @param today - Today, as a timestamp.
   */
  private constructor(owner: CityEngine, hidden: LineId[], plan: PlanId | null, today: number) {
    this.owner = owner;
    this.stored = owner.city;
    this.attribution = this.stored.meta.attribution;
    this.hidden = hidden;
    this.shown = owner.shown(hidden);
    // A plan building on a line hidden goes with it: the network is shown as built.
    this.plan = plan !== null && this.shown.city.plans[plan] ? plan : null;
    this.planOnly = isPlanOnly(this.shown.city);
    const engine = owner.engine(hidden, this.plan);
    this[ENGINE] = engine;
    this.index = engine.index;
    this.timeline = engine.timeline;
    this.range = { start: engine.timeline.start, end: Math.max(today, engine.timeline.lastDate), today };
    this.playheads = new Playheads(engine.timeline, this.range);
    this.extent = engine.index.extent;
    this.moments = {
      index: this.index,
      timeline: this.timeline,
      playheads: this.playheads,
      finder: new RouteFinder(this.index, this.timeline),
      statsAt: cursor => engine.statsAt(cursor),
      trains: cursor => engine.trainService(cursor),
      openings: () => this.stationOpenings(),
      scene: moment => this.scene(moment),
    };
    this.thisYear = yearOf(today);
  }

  /**
   * A city's facts as a moment shows it, a new set each call, asked of the city's one engine
   * (`CityEngine.for`): the network shown is the one it made the first time it was asked for, whoever
   * asked; the day is the asker's.
   *
   * @param city - The city, as the parser reads it.
   * @param options - A plan to build on it, its lines hidden (those hidden at first, unless said), and today.
   * @returns Its facts.
   */
  public static create(city: City, options: NetworkFactsOptions = {}): NetworkFacts {
    const hidden = options.hidden ? linesNamed(city, options.hidden) : city.hiddenAtFirst;
    return new NetworkFacts(CityEngine.for(city), hidden, options.plan ?? null, options.today ?? todayTimestamp());
  }

  /**
   * Each network with the lines a person may show or hide, hidden ones too.
   *
   * @returns Each, in the network's order.
   */
  public networkChoices(): NetworkChoice[] {
    return networkChoicesOf(this.stored, this.hidden);
  }

  /**
   * The plan a city opens on, before its facts are made with it: the one asked for, if it has it;
   * else, for a network never built, its first.
   *
   * @param city - The city, as the parser reads it.
   * @param asked - The plan an address names, if any.
   * @returns The plan's id, or none.
   */
  public static planToOpen(city: City, asked: unknown): PlanId | undefined {
    if (typeof asked === 'string' && isPlanIn(city, asked)) return asked;
    return isPlanOnly(city) ? firstPlanOf(city) : undefined;
  }

  /**
   * Where a station of the network is.
   *
   * @param station - The station.
   * @returns Its coordinate.
   */
  public readonly coordinateOf = (station: StationId): LngLat => this.index.coordOf(station);

  /**
   * A segment's track, by the id an answer names it by: the scene's, a change on the map's, a route's or a reach's.
   *
   * @param segment - The segment's id.
   * @returns Its track.
   */
  public readonly trackOf = (segment: SegmentId): SegmentTrack => this.index.segmentOf(segment);

  /**
   * The network at a glance, for a picture of it: each line's track today, or a network never
   * built, its first plan's, dashed; and the box round it, what the picture frames.
   *
   * @returns The track by line, bottom first, and its extent.
   */
  public sketch(): NetworkSketch {
    const { engine, cursor } = this.asBuilt();
    return sketchOf(engine.index, engine.timeline, cursor, this.planOnly);
  }

  /**
   * How the network sums up, for a list of cities: its city, and the network as `today()` counts it, one
   * never built by its first plan. Whichever plan is built, the network shown.
   *
   * @returns Its summary.
   */
  public summary(): NetworkSummary {
    const { engine, cursor } = this.asBuilt();
    return summaryOf(this.shown.city, engine.statsAt(cursor), this.opening()?.time ?? null, this.planOnly);
  }

  /**
   * The network's first opening, in facts: the first change on a date that opens a line's track, the
   * day it opened and the stations it opened with; `null` for a network never built. When the network
   * opened, wherever it is said: the summary's year is its.
   *
   * @returns The change, or `null`.
   */
  public opening(): ChangeInfo | null {
    const step = this.timeline.steps.find(candidate => candidate.kind === 'open' && !candidate.planned);
    return step ? this.changeInfoOf(step) : null;
  }

  /**
   * The days its history spans: from the day it opened (`opening`) to its last dated change's, a plan's
   * left out; `null` for a network never built.
   *
   * @returns The span, or `null`.
   */
  public span(): HistorySpan | null {
    const from = this.opening()?.time ?? null;
    return from === null ? null : { from, to: this.timeline.lastDate };
  }

  /**
   * Every plan the city has, and what each would add to the network it is laid on (`Playheads.laid`):
   * every dated change done, and what is closed with no return dated back.
   *
   * @returns The plans, in the network's order.
   */
  public plans(): PlanInfo[] {
    const { city } = this.shown;
    const { cursor } = this.playheads.laid();
    const { stations } = networkAt(this.index, this.timeline, cursor);
    const has = (station: StationId): boolean => {
      if (stations.has(station)) return true;
      const status = isStationIn(this.index.city, station) ? stationStatusAt(this.index, this.timeline, station, cursor) : null;
      return status?.kind === 'closed' || status?.kind === 'passing';
    };
    return entriesOf(city.plans).map(([id, plan]) => ({
      id,
      ...namesOf(plan),
      status: plan.status,
      ...(plan.description !== null && { description: plan.description }),
      narration: plan.narration,
      closing: plan.closing,
      facts: planFacts(plan, this.owner.built(this.hidden, id), has),
    }));
  }

  /**
   * How the videos' voice says the names its plans' words use (`Network.pronunciations`): each
   * one's sounds, in the voice's phonemes, by the name as written; none for a city that gives none.
   *
   * @returns The sounds, by name.
   */
  public pronunciations(): Readonly<Record<string, string>> {
    return this.stored.pronunciations;
  }

  /**
   * A line by a string that may be its id, if the network has it (its plan built on it): where an
   * address's line becomes one.
   *
   * @param id - The string.
   * @returns The line's id and name, or `null`.
   */
  public findLine(id: string): { id: LineId; name: string } | null {
    return isLineIn(this.index.city, id) ? { id, name: this.index.lineOf(id).name } : null;
  }

  /**
   * A station by a string that may be its id, if the network has it (its plan built on it): where an
   * address's station becomes one.
   *
   * @param id - The string.
   * @returns The station's id, or `null`.
   */
  public findStation(id: string): StationId | null {
    return isStationIn(this.index.city, id) ? id : null;
  }

  /**
   * A station by a string that may be its id, among what the city has whatever is hidden now: what a
   * link may name and be kept by, though the network shown has it only once its line shows.
   *
   * @param id - The string.
   * @returns Its id, or `null`.
   */
  public stationOfCity(id: string): StationId | null {
    return isStationIn(this.stored, id) || isStationIn(this.index.city, id) ? id : null;
  }

  /**
   * A line's own colour, in each theme.
   *
   * @param line - The line id.
   * @returns Its colours.
   */
  public colorOf(line: LineId): LineColor {
    return this.index.colorOf(line);
  }

  /**
   * Every line a user can toggle.
   *
   * @returns The lines, in the network's order.
   */
  public lines(): LineInfo[] {
    return this.index.lineIds.map(id => this.line(id));
  }

  /**
   * One line, as `lines()` lists it: its names, its network, its colours and when it opened.
   *
   * @param id - The line id.
   * @returns The line.
   */
  public line(id: LineId): LineInfo {
    return lineInfoOf(this.index, id);
  }

  /**
   * Which of two lines comes first in the network's order: the order they lie side by side in, and a
   * station takes its first line's colour by.
   *
   * @param first - A line id.
   * @param second - Another line id.
   * @returns Negative if `first` comes first, positive if `second` does, 0 for the same place.
   */
  public compareLines(first: LineId, second: LineId): number {
    return this.index.compareLines(first, second);
  }

  /**
   * Every change in the history, planned ones last, in facts, as each will play.
   *
   * @returns The changes, in the order they play.
   */
  public changes(): ChangeInfo[] {
    return this.timeline.steps.map(step => this.changeInfoOf(step));
  }

  /**
   * One change as the map plays it, in facts (`ChangeOnMap`): what it opens, closes or changes, by id; a
   * stretch's front, the way it runs, where it stops, what it brings to each station and the transfers
   * it links; whether a station it closes stays served; what it does to each station it is about. For
   * the map to time and draw.
   *
   * @param index - Its place in the history (`ChangeInfo.index`).
   * @returns The change on the map.
   */
  public changeOnMap(index: number): ChangeOnMap {
    return changeOnMapOf(this.index, this.timeline, required(this.timeline.steps[index], `change ${index}`));
  }

  /**
   * A station's names at a playhead, or at the changes done and the clock alone: as it was called then, a
   * rename of that day once its own change has played. Around a change, `playheads.after(index + 1)` names
   * its stations as it leaves them, and `playheads.before(index)` a station it renames as it was called before.
   *
   * @param station - The station id.
   * @param playhead - When: the changes done and the clock, its progress not needed.
   * @returns Its names then.
   */
  public namesAt(station: StationId, playhead: Pick<Playhead, 'cursor' | 'time'>): Names {
    return this.timeline.names.ofStation(station, playhead.cursor, playhead.time);
  }

  /**
   * The network year by year up to this one, how many stations opened in each decade, each by the day
   * it opened (`stationOpenings`), and the busiest; none while no year has a station on the map, as for
   * a network never built, which has only its plans.
   *
   * @returns Its growth, or `null`.
   */
  public growth(): NetworkGrowth | null {
    const years = this.networkHistory();
    if (years.every(year => year.stations === 0)) return null;
    const decades = openingsByDecade([...this.stationOpenings().values()].map(yearOf).filter(year => year <= this.thisYear));
    return { years, decades, busiest: busiestDecade(decades) };
  }

  /**
   * The network today, for the questions about it now: every dated change on or before today played.
   *
   * @returns The questions, each answered for today.
   */
  public today(): FactsAt {
    return this.asOf(this.playheads.today());
  }

  /**
   * The network as built, for the questions about it as it stands: today, as `summary` and `sketch`
   * count it; a network never built, its first plan whole, whichever plan these facts build.
   *
   * @returns The questions, each answered for the network as built.
   */
  public built(): FactsAt {
    const first = this.planOnly ? firstPlanOf(this.shown.city) : undefined;
    if (first === undefined) return this.today();
    if (first === this.plan) return this.asOf(this.playheads.end());
    return NetworkFacts.create(this.stored, { plan: first, hidden: this.hidden, today: this.range.today }).built();
  }

  /**
   * The network at a moment, for the questions about it then.
   *
   * @param moment - The moment: the map's `time`.
   * @returns The questions, each answered for that moment.
   */
  public asOf(moment: Playhead): FactsAt {
    return new FactsAt(this.moments, moment);
  }

  /**
   * The network as the map draws it at a moment (`Scene`): each line's track and what it is, the stations
   * on the map and what each is, the transfers, and what is closed for a spell, with where its marks go.
   * Worked out once a moment, the last few kept, as a change asks for the same ones again and again.
   *
   * @param moment - The changes done, and whether the next one has its say yet.
   * @returns The scene.
   */
  public scene(moment: SceneMoment): Scene {
    const key = `${moment.cursor}|${moment.stepping}`;
    const known = this.scenes.get(key);
    if (known) return known;
    const scene = sceneAt(this.index, this.timeline, moment);
    this.scenes.set(key, scene);
    for (const oldest of [...this.scenes.keys()].slice(0, -SCENES_KEPT)) this.scenes.delete(oldest);
    return scene;
  }

  /**
   * How much of a city is near a station, within its outline: on any date, and year by year.
   *
   * @param boundary - The city's outline.
   * @returns Its coverage, measured once per outline.
   */
  public coverage(boundary: CityBoundary): CoverageMeasure {
    const known = this.coverages.get(boundary);
    if (known) return known;
    const measure = new CoverageMeasure(boundary, this.index, this.timeline, this.range.today);
    this.coverages.set(boundary, measure);
    return measure;
  }

  /**
   * The network as a sum or a picture takes it: today, or a network never built, its first plan whole.
   *
   * @returns The engine to ask, and the cursor to ask at.
   */
  private asBuilt(): { engine: NetworkEngine; cursor: number } {
    const first = this.planOnly ? firstPlanOf(this.shown.city) : undefined;
    if (first === undefined) return { engine: this[ENGINE], cursor: this.playheads.today().cursor };
    const engine = first === this.plan ? this[ENGINE] : this.owner.engine(this.hidden, first);
    return { engine, cursor: engine.timeline.steps.length };
  }

  /**
   * A change of the history, in facts, at its place in it (`ChangeInfo.index`), for whoever shows it to
   * say (`core`'s `namedChangeOf`).
   *
   * @param step - The change.
   * @returns Its facts.
   */
  private changeInfoOf(step: Step): ChangeInfo {
    return { index: step.index, ...changeOf(step, { index: this.index, timeline: this.timeline }) };
  }

  /**
   * The network year by year, worked out once.
   *
   * @returns Its history up to this year.
   */
  private networkHistory(): YearStats[] {
    this.history ??= networkHistory(this.index, this.timeline, this.thisYear);
    return this.history;
  }

  /**
   * The day each station opened, worked out once.
   *
   * @returns Each station's, by id; one only a plan opens is not in it.
   */
  private stationOpenings(): ReadonlyMap<StationId, number> {
    this.openings ??= stationOpenings(this.index, this.timeline);
    return this.openings;
  }
}
