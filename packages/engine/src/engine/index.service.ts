import type { City, CityLine, CitySegment, CitySegmentLine, CityStation } from '@raillineage/parser/city.types';
import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { BuiltSection } from '@raillineage/parser/plan.types';
import { entriesOf, keysOf, pushTo } from '@raillineage/utils/collection.utils';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';
import { boundsOf, cumulativeDistances } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineColor, NamedLine, Names } from '../facts/facts.types';
import type { SegmentTrack } from '../facts/geometry.types';
import type { LineGap, LineSegment, TrackSegment } from './engine.types';
import { outsideGaps } from './gaps.utils.ts';
import { lineColorOf } from './lineColor.utils.ts';
import { namesOf } from './names.utils.ts';
import { orientSegments } from './orientation.utils.ts';
import { returnDated } from './spells.utils.ts';

/**
 * The network, indexed for drawing: segments with their distances and direction of travel
 * precomputed, and one `LineSegment` per (segment, line, period) with its dates as timestamps: a line
 * suspended on a segment and back is two periods there, linked; a line left out for a while (a gap)
 * is two there, apart. A plan built on the network adds one
 * undated `LineSegment` per line its sections put on a segment.
 */
export class NetworkIndex {
  /** The city this index was built from: as shown, its plan built on it, if one was asked for. */
  public readonly city: City;
  /** Every track segment, in the network's order. */
  public readonly segments: TrackSegment[];
  /** Each track segment, by its id. */
  private readonly segmentsById: Map<SegmentId, TrackSegment>;
  /** Every line on every segment, one entry per period. */
  public readonly lineSegments: LineSegment[] = [];
  /** Lines a user can see and toggle: every line but pseudo lines (alias targets). */
  public readonly lineIds: LineId[];
  /**
   * The network's extent: the box round its track (`extentOf`), every segment's, a plan's built on it
   * included; `null` for a network with none, never built and no plan built on it.
   */
  public readonly extent: Bounds | null;
  /**
   * The network's middle, which its history plays out from: a line's stretches opening or closing on one
   * day play nearest it first, and one that meets nothing on the map grows from its end nearest it (or,
   * closing, shrinks back to it). It is the middle of the box round the network's own track, a plan's
   * left out, so a plan built on it plays the history as it is without it; for a network never built,
   * the middle of its plan's. One with no track has the origin.
   */
  public readonly centre: LngLat;
  /** The plan built on the network, section by section; none without one. */
  public readonly sections: BuiltSection[];
  /** Each line's position in the network: also the order lines sit side by side on shared track. */
  private readonly lineOrder: Map<LineId, number>;
  /** The stations each station has a transfer to. */
  private readonly transfersByStation = new Map<StationId, StationId[]>();
  /** Line segments touching each station. */
  private readonly lineSegmentsByStation = new Map<StationId, LineSegment[]>();
  /** Each line's line segments, in the network's order. */
  private readonly lineSegmentsByLine = new Map<LineId, LineSegment[]>();
  /** The stretches of time each line is left out, if any. */
  public readonly gaps: ReadonlyMap<LineId, readonly LineGap[]>;

  /**
   * @param city - The city: with a plan's track, if one is built on it (`buildPlan`).
   * @param drawn - What else is drawn on it: none of either without.
   * @param drawn.sections - That plan's sections, in order.
   * @param drawn.gaps - The stretches of time each line is left out: the years it was drawn as a line hidden.
   */
  public constructor(
    city: City,
    { sections = [], gaps = new Map() }: { sections?: BuiltSection[] | undefined; gaps?: ReadonlyMap<LineId, readonly LineGap[]> } = {},
  ) {
    this.city = city;
    this.sections = sections;
    this.gaps = gaps;
    this.lineOrder = new Map(keysOf(city.lines).map((line, position) => [line, position]));
    this.lineIds = entriesOf(city.lines)
      .filter(([, line]) => !line.pseudo)
      .map(([id]) => id);
    this.segments = city.segments.map(segment => this.indexSegment(segment));
    this.segmentsById = new Map(this.segments.map(segment => [segment.id, segment]));
    for (const [position, section] of sections.entries()) {
      for (const id of section.segments)
        this.addLineSegment({ segment: this.segmentOf(id), line: section.line, opens: Infinity, closes: null, section: position, previous: null, next: null });
    }
    for (const [segment, travel] of orientSegments(this.segments)) segment.travel = travel;
    this.extent = this.extentOf(this.segments);
    // A plan's new track has no line of the city's on it: its sections say where its lines run.
    const ownExtent = this.extentOf(city.segments.filter(segment => keysOf(segment.lines).length > 0)) ?? this.extent;
    const [[west, south], [east, north]] = ownExtent ?? [
      [0, 0],
      [0, 0],
    ];
    this.centre = [(west + east) / 2, (south + north) / 2];
    for (const { stationA, stationB } of city.transfers) {
      pushTo(this.transfersByStation, stationA, stationB);
      pushTo(this.transfersByStation, stationB, stationA);
    }
  }

  /**
   * Sorts line ids into side-by-side order.
   *
   * @param first - A line id.
   * @param second - Another line id.
   * @returns Negative if `first` sits left of `second`.
   */
  public readonly compareLines = (first: LineId, second: LineId): number => (this.lineOrder.get(first) ?? 0) - (this.lineOrder.get(second) ?? 0);

  /**
   * Where a station is.
   *
   * @param station - A station id.
   * @returns Its coordinate.
   */
  public coordOf(station: StationId): LngLat {
    return this.stationOf(station).coordinate;
  }

  /**
   * The box round some of the network's track, every point of it: the one rule for what frames track,
   * the network's extent all of it (`extent`), a picture of the network today the track it draws.
   *
   * @param segments - The segments.
   * @returns The box, or `null` for none.
   */
  public extentOf(segments: Iterable<Pick<SegmentTrack, 'coordinates'>>): Bounds | null {
    return boundsOf([...segments].flatMap(segment => segment.coordinates));
  }

  /**
   * A segment, by its id.
   *
   * @param segment - Its id.
   * @returns The segment.
   */
  public segmentOf(segment: SegmentId): TrackSegment {
    return required(this.segmentsById.get(segment), `segment ${segment}`);
  }

  /**
   * A station's details.
   *
   * @param station - A station id.
   * @returns The station.
   */
  public stationOf(station: StationId): CityStation {
    return required(this.city.stations[station], `station ${station}`);
  }

  /**
   * A line's details.
   *
   * @param line - A line id.
   * @returns The line.
   */
  public lineOf(line: LineId): CityLine {
    return required(this.city.lines[line], `line ${line}`);
  }

  /**
   * A line's own colour, in each theme.
   *
   * @param line - A line id.
   * @returns Its colours.
   */
  public colorOf(line: LineId): LineColor {
    return lineColorOf(this.lineOf(line));
  }

  /**
   * A station's names on a date, as `namesOf` gives them: former ones until the day they changed.
   *
   * @param station - A station id.
   * @param time - The date's timestamp; today's names without one.
   * @returns Its names then.
   */
  public stationNames(station: StationId, time = Infinity): Names {
    return namesOf(this.namedAt(station, time));
  }

  /**
   * A line's name as people say it.
   *
   * @param line - A line id.
   * @returns Its full name where it has one; else "<name> line", or a pseudo line's own name as it is.
   */
  public lineName(line: LineId): string {
    const info = this.lineOf(line);
    if (info.fullName) return info.fullName;
    return info.pseudo ? info.name : `${info.name} line`;
  }

  /**
   * A line's names: its name as people say it (`lineName`), and its names in other languages.
   *
   * @param line - A line id.
   * @returns Its names.
   */
  public lineNames(line: LineId): Names {
    return { name: this.lineName(line), otherNames: namesOf(this.lineOf(line)).otherNames };
  }

  /**
   * A line by its id, its names as people say them, and its colours.
   *
   * @param line - A line id.
   * @returns The line.
   */
  public namedLine(line: LineId): NamedLine {
    return { id: line, ...this.lineNames(line), color: this.colorOf(line) };
  }

  /**
   * When a line first ran as itself: its first opening, or, for a line drawn as another until a
   * date (an alias), that date, or its first opening after it where it was out then (a gap). A line
   * that exists only to be drawn as first ran with the first line drawn as it.
   *
   * @param line - A line id.
   * @returns A timestamp; `Infinity` for a line only a plan builds.
   */
  public lineOpens(line: LineId): number {
    if (this.lineOf(line).pseudo) {
      const drawnAsIt = entriesOf(this.city.lines).filter(([, other]) => other.aliases.some(alias => alias.as === line));
      return Math.min(...drawnAsIt.flatMap(([id]) => this.lineSegmentsOf(id).map(lineSegment => lineSegment.opens)));
    }
    const ownFrom = Math.max(...this.lineOf(line).aliases.map(alias => alias.until));
    const runsAsItself = this.lineSegmentsOf(line).filter(lineSegment => lineSegment.closes === null || lineSegment.closes > ownFrom);
    return Math.min(...runsAsItself.map(lineSegment => Math.max(lineSegment.opens, ownFrom)));
  }

  /**
   * Whether a line goes out at a moment (a gap starts): what it is drawn as changing then shows nowhere.
   *
   * @param line - A line id.
   * @param time - A timestamp.
   * @returns True if one of its gaps starts then.
   */
  public goesOutAt(line: LineId, time: number): boolean {
    return (this.gaps.get(line) ?? []).some(gap => gap.from === time);
  }

  /**
   * The stations a station has a transfer to.
   *
   * @param station - A station id.
   * @returns Their ids.
   */
  public transfersAt(station: StationId): StationId[] {
    return this.transfersByStation.get(station) ?? [];
  }

  /**
   * The line segments touching a station.
   *
   * @param station - A station id.
   * @returns Every line on every segment ending there.
   */
  public lineSegmentsAt(station: StationId): LineSegment[] {
    return this.lineSegmentsByStation.get(station) ?? [];
  }

  /**
   * A line's line segments.
   *
   * @param line - A line id.
   * @returns It on every segment, one entry per period.
   */
  public lineSegmentsOf(line: LineId): LineSegment[] {
    return this.lineSegmentsByLine.get(line) ?? [];
  }

  /**
   * Prepares one segment for drawing and indexes the lines running over it.
   *
   * @param segment - The segment as the city has it.
   * @returns The prepared segment; its `travel` is set afterwards, once all segments exist.
   */
  private indexSegment(segment: CitySegment): TrackSegment {
    const reversedCoordinates = segment.coordinates.toReversed();
    const distances = cumulativeDistances(segment.coordinates);
    const trackSegment: TrackSegment = {
      id: segment.id,
      stationA: segment.stationA,
      stationB: segment.stationB,
      coordinates: segment.coordinates,
      reversedCoordinates,
      distances,
      reversedDistances: cumulativeDistances(reversedCoordinates),
      lengthKm: distances.at(-1) ?? 0,
      tracks: segment.tracks,
      travel: 1,
    };
    for (const [line, dates] of entriesOf(segment.lines)) this.indexLineOnSegment(trackSegment, line, dates);
    return trackSegment;
  }

  /**
   * Indexes one line's periods on a segment: a period per spell it runs there, cut where the line is left out.
   *
   * @param trackSegment - The prepared segment.
   * @param line - The line's id.
   * @param dates - Its dates on the segment, as the city has them.
   */
  private indexLineOnSegment(trackSegment: TrackSegment, line: LineId, dates: CitySegmentLine): void {
    // Each spell without trains ends one period and starts the next: on no day, while nobody has said when they are back.
    const starts = [dates.open, ...dates.suspended.map(returnDated)];
    const ends = [...dates.suspended.map(spell => spell.from), dates.close];
    // The period before, while it ran up to the spell: one a gap cut short leaves the next apart.
    let previous: LineSegment | null = null;
    for (const [period, opens] of starts.entries()) {
      const closes = ends[period] ?? null;
      const pieces = outsideGaps(opens, closes, this.gaps.get(line) ?? []).map((piece): LineSegment => ({
        segment: trackSegment,
        line,
        ...piece,
        section: null,
        previous: null,
        next: null,
      }));
      const [first] = pieces;
      if (first && previous && first.opens === opens) {
        first.previous = previous;
        previous.next = first;
      }
      for (const piece of pieces) this.addLineSegment(piece);
      const last = pieces.at(-1);
      previous = last?.closes === closes ? last : null;
    }
  }

  /**
   * Indexes one line's period on a segment, by its line, and at the stations it ends at.
   *
   * @param lineSegment - The line segment.
   */
  private addLineSegment(lineSegment: LineSegment): void {
    this.lineSegments.push(lineSegment);
    pushTo(this.lineSegmentsByLine, lineSegment.line, lineSegment);
    for (const station of [lineSegment.segment.stationA, lineSegment.segment.stationB]) pushTo(this.lineSegmentsByStation, station, lineSegment);
  }

  /**
   * A station, or the former name it had on a date.
   *
   * @param station - A station id.
   * @param time - The date's timestamp.
   * @returns What it was called then, with that name's other languages.
   */
  public namedAt(station: StationId, time: number): Pick<CityStation, 'name' | 'names'> {
    const info = this.stationOf(station);
    return info.formerNames.find(former => time < former.until) ?? info;
  }
}
