import type { LineId, StationId } from '@raillineage/parser/network.types';
import { fromEntriesOf } from '@raillineage/utils/collection.utils';
import { toIsoDate, toTimestamp } from '@raillineage/utils/date.utils';
import { statsDrawn } from '../engine/history.utils.ts';
import type { NetworkIndex } from '../engine/index.service';
import { directionsAt, lineLengthKm, lineRuns, lineStatusAt, stepChangesLine } from '../engine/lineDetails.utils.ts';
import { namesOf } from '../engine/names.utils.ts';
import { callDatesAt } from '../engine/stationStatus.utils.ts';
import type { Timeline } from '../engine/timeline.service';
import type { RouteFinder } from '../route/finder.service';
import type { TrainService } from '../trains/trains.service';
import { closuresAt } from './closures.utils.ts';
import { REACH_BANDS } from './facts.constants.ts';
import type {
  ClosureInfo,
  LineDetails,
  LineDirection,
  LineInfo,
  NamedLine,
  Names,
  NetworkRecords,
  NetworkStats,
  Playhead,
  ReachInfo,
  RouteInfo,
  RouteStrength,
  StationInfo,
  StationSummary,
  TransferInfo,
} from './facts.types';
import { bandOf, byOpening, lineInfoOf, linesAsDrawn, reachedSegments, recordsOf } from './facts.utils.ts';
import type { MomentSource } from './moment.types';
import { linesAt } from './scene.utils.ts';

/**
 * The network at one moment, and every question about it then. Every answer says what the map draws
 * at that moment: a line drawn as another then (`LineAlias`) is that line, in a station's lines, a
 * route's legs, a line's stops and the records. The rule is `Timeline.drawnAs`, and this class asks it
 * for every answer, so none can name a line the map does not.
 */
export class FactsAt {
  /** The network, indexed. */
  private readonly index: NetworkIndex;
  /** Its history as steps. */
  private readonly timeline: Timeline;
  /** Where in its history the map can be. */
  private readonly playheads: MomentSource['playheads'];
  /** Finds routes, and how far one gets, between its stations. */
  private readonly finder: RouteFinder;
  /** The network's size at a cursor. */
  private readonly sizeAt: MomentSource['statsAt'];
  /** The trains the network runs at a cursor. */
  private readonly trainsAt: MomentSource['trains'];
  /** The day each station opened, worked out the first time it is asked for. */
  private readonly openings: MomentSource['openings'];
  /** The network as the map draws it at a moment. */
  private readonly sceneAt: MomentSource['scene'];
  /** The moment asked about. */
  private readonly moment: Playhead;

  /**
   * @param source - The network and what its answers draw on.
   * @param moment - The moment: the map's `time`.
   */
  public constructor(source: MomentSource, moment: Playhead) {
    this.index = source.index;
    this.timeline = source.timeline;
    this.playheads = source.playheads;
    this.finder = source.finder;
    this.sizeAt = source.statsAt;
    this.trainsAt = source.trains;
    this.openings = source.openings;
    this.sceneAt = source.scene;
    this.moment = moment;
  }

  /**
   * The stations on the map, for a search: each with how many lines call there, and their colours.
   *
   * @returns The stations a line calls at.
   */
  public stations(): StationSummary[] {
    const { cursor } = this.moment;
    return [...this.timeline.stationsOnMap(cursor)].flatMap(station => {
      const lines = this.timeline.linesCallingAt(station, cursor);
      // A station the track passes but no line calls at is not one to look for.
      if (lines.length === 0) return [];
      const colors = lines.map(line => this.index.colorOf(line));
      return [
        {
          id: station,
          lines: lines.length,
          // Lines sharing a colour show it once.
          colors: [...new Map(colors.map(color => [`${color.light} ${color.dark}`, color])).values()],
        },
      ];
    });
  }

  /**
   * A station's names at the moment: a rename of the moment's day shows once its step has played.
   *
   * @param station - The station id.
   * @returns Its names then.
   */
  public names(station: StationId): Names {
    return this.timeline.names.ofStation(station, this.moment.cursor, this.moment.time);
  }

  /**
   * The network's heart at the moment: the station with the most lines to be had (`linesAt`: those
   * calling there and those away from it for a spell, then, while it is served, those a transfer away),
   * of those that tie the first the scene lists, as the track reaches them.
   *
   * @returns The station; `null` for a moment with none on the map.
   */
  public heart(): StationId | null {
    const { stations } = this.sceneAt({ cursor: this.moment.cursor, stepping: false });
    let heart: StationId | null = null;
    let most = 0;
    for (const station of stations.keys()) {
      const lines = linesAt(this.index, stations, station).length;
      if (lines <= most) continue;
      heart = station;
      most = lines;
    }
    return heart;
  }

  /**
   * A station's lines as they are drawn, with when each first called there and, if it has, stopped: its
   * track, or its calls there while the track stays (`callDatesAt`), and whether it calls there at the
   * moment; when it opened (`stationOpenings`); its former names by the moment, and its transfers then.
   *
   * @param id - The station id.
   * @returns The station's details.
   */
  public station(id: StationId): StationInfo {
    const { cursor, time } = this.moment;
    const info = this.index.stationOf(id);
    const calling = new Set(this.timeline.linesCallingAt(id, cursor));
    const dated = [...callDatesAt(this.index, this.timeline, id)].map(([line, dates]) => ({
      drawn: this.timeline.drawnAs(line, cursor),
      // A plan's has no date: Infinity.
      opened: dates.opened === Infinity ? null : toIsoDate(dates.opened),
      // The line stopped calling here, or its track here closed.
      closed: dates.closed === null ? undefined : toIsoDate(dates.closed),
    }));
    const lines = linesAsDrawn(dated).map(({ drawn, opened, closed }) => ({
      ...this.index.namedLine(drawn),
      opened,
      ...(closed && { closed }),
      calls: calling.has(drawn),
    }));
    const named = this.timeline.names.namedOn(id, cursor, time);
    const opened = this.openings().get(id);
    return {
      id,
      opened: opened === undefined ? null : toIsoDate(opened),
      lines: lines.toSorted(byOpening),
      // Only the names it had dropped by the moment.
      formerNames: (info.formerNames ?? []).filter(former => toTimestamp(former.until) <= named).map(former => ({ ...namesOf(former), until: former.until })),
      transfers: this.transfersFrom(id),
    };
  }

  /**
   * A line as it is drawn: what it is at the moment (`lineStatusAt`), its stops in order, by branch, the
   * other lines to be had at each, how long it is, and the changes that made it.
   *
   * @param id - The line id: one drawn as another then is that line.
   * @returns The line's details.
   */
  public line(id: LineId): LineDetails {
    const { cursor } = this.moment;
    const drawn = this.timeline.drawnAs(id, cursor);
    const lines = this.timeline.linesDrawnAs(drawn, cursor);
    const branches = lineRuns(this.index, this.timeline, lines, cursor).map(run => run.stops);
    const info: LineInfo = lineInfoOf(this.index, drawn);
    return {
      ...info,
      status: lineStatusAt(this.index, this.timeline, lines, cursor),
      stations: new Set(branches.flatMap((run, position) => (position === 0 ? run : run.slice(1)))).size,
      km: lineLengthKm(this.index, this.timeline, lines, cursor),
      branches,
      interchanges: this.othersAt(drawn, branches.flat()),
      changes: this.timeline.steps.filter(step => lines.some(line => stepChangesLine(step, line))).map(step => step.index),
    };
  }

  /**
   * The stops either side of a station, on each line calling there, the way its trains go.
   *
   * @param station - The station id.
   * @returns Its directions, by line as drawn.
   */
  public directions(station: StationId): Map<LineId, LineDirection[]> {
    const { cursor } = this.moment;
    return new Map(
      this.timeline
        .linesCallingAt(station, cursor)
        .map(line => [line, directionsAt(station, lineRuns(this.index, this.timeline, this.timeline.linesDrawnAs(line, cursor), cursor))] as const),
    );
  }

  /**
   * The network's records: the stations open longest, those most lines call at, and the longest lines.
   *
   * @param count - How many of each.
   * @returns The records.
   */
  public records(count: number): NetworkRecords {
    return recordsOf({ index: this.index, timeline: this.timeline, openings: this.openings() }, count, this.moment);
  }

  /**
   * The ways between two stations, fastest first: for each, the lines to ride, where to change, about
   * how long it takes, and what it is best at. The way that changes least is said to where it changes
   * less than the fastest.
   *
   * @param from - The station to start at.
   * @param to - The station to get to.
   * @returns The routes; none if the network then has none.
   */
  public routes(from: StationId, to: StationId): RouteInfo[] {
    const options = this.finder.options(from, to, this.moment.cursor);
    const fewest = Math.min(...options.map(route => route.changes));
    return options.map((route, position) => ({
      from,
      to,
      legs: route.legs.map(leg =>
        leg.kind === 'walk'
          ? { kind: 'walk', from: leg.from, to: leg.to, minutes: leg.minutes }
          : {
              kind: 'ride',
              line: this.index.namedLine(leg.line),
              stops: leg.stops,
              minutes: leg.minutes,
              km: leg.km,
            },
      ),
      minutes: route.minutes,
      km: route.km,
      changes: route.changes,
      segments: route.legs.map(leg => (leg.kind === 'ride' ? leg.segments : [])),
      best: [
        ...(position === 0 ? (['fastest'] as const) : []),
        ...(route.changes === fewest && fewest < (options[0]?.changes ?? 0) ? (['fewest-changes'] as const) : []),
      ] satisfies RouteStrength[],
    }));
  }

  /**
   * How long it takes to get from a station to every other, by the fastest routes.
   *
   * @param from - The station to start at.
   * @returns The stations it gets to, soonest first, the bands they are coloured in, and the track it colours; `null` if no line calls there then.
   */
  public reach(from: StationId): ReachInfo | null {
    const { cursor } = this.moment;
    const minutes = this.finder.reach(from, cursor);
    if (minutes.size === 0) return null;
    // The search reaches stations soonest first, so they come in that order.
    const stations = [...minutes].filter(([station]) => station !== from).map(([id, time]) => ({ id, minutes: time, band: bandOf(time) }));
    // Each open segment once, though several lines run on it.
    const open = new Map(
      this.index.lineSegments
        .filter(lineSegment => this.timeline.isOpen(lineSegment, cursor))
        .map(lineSegment => [lineSegment.segment.index, lineSegment.segment]),
    );
    const track = reachedSegments(minutes, open.values()).map(reached => ({ segment: reached.segment, band: bandOf(reached.minutes) }));
    return { from, stations, bands: REACH_BANDS, track };
  }

  /**
   * The lines that had opened as themselves by the moment (`LineInfo.opened`); in a plan, every line.
   *
   * @returns Their ids.
   */
  public linesOpened(): Set<LineId> {
    const inPlan = this.playheads.inPlan(this.moment);
    return new Set(this.index.lineIds.filter(line => inPlan || this.index.lineOpens(line) <= this.moment.time));
  }

  /**
   * What is closed for a while at the moment, to come back (`closuresAt`): stretches of track, as far as
   * they return on one day, and stations a line runs through without calling.
   *
   * @returns Them in the lines' order, the soonest back first.
   */
  public closures(): ClosureInfo[] {
    return closuresAt(this.index, this.timeline, this.moment);
  }

  /**
   * The trains the network runs at the moment: a service worked out from its track, the same way for any
   * city, and where each train is by the clock.
   *
   * @returns Its trains.
   */
  public trains(): TrainService {
    return this.trainsAt(this.moment.cursor);
  }

  /**
   * How many stations, km of track and lines there are at the moment, a change partway counted as far
   * as it has been drawn (`statsDrawn`): the one count, what the map's `time` says of a playhead too.
   *
   * @returns The stats.
   */
  public stats(): NetworkStats {
    const { cursor, progress } = this.moment;
    return progress === 0 ? this.sizeAt(cursor) : statsDrawn(this.sizeAt(cursor), this.sizeAt(cursor + 1), progress);
  }

  /**
   * The other lines to be had at a line's stops, by the one rule of an interchange (`linesAt`), which the
   * heart is found by too: a stop on the line alone left out.
   *
   * @param line - The line, as drawn.
   * @param stops - Its stops.
   * @returns The others at each stop that has some.
   */
  private othersAt(line: LineId, stops: readonly StationId[]): Partial<Record<StationId, NamedLine[]>> {
    const { stations } = this.sceneAt({ cursor: this.moment.cursor, stepping: false });
    return fromEntriesOf(
      [...new Set(stops)].flatMap(stop => {
        const others = linesAt(this.index, stations, stop).filter(other => other !== line);
        return others.length === 0 ? [] : [[stop, others.map(other => this.index.namedLine(other))] as const];
      }),
    );
  }

  /**
   * The stations a station changes to, with their lines then.
   *
   * @param station - The station id.
   * @returns Each one on the map then.
   */
  private transfersFrom(station: StationId): TransferInfo[] {
    return this.index.transfersAt(station).flatMap(other => {
      const lines = this.timeline.linesCallingAt(other, this.moment.cursor);
      if (lines.length === 0) return [];
      return [{ id: other, lines: lines.map(line => this.index.namedLine(line)) }];
    });
  }
}
