import type { LineId, NetworkId, PlanId, PlanStatus, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { Bounds, LngLat } from '@raillineage/utils/geometry.types';

// The shapes of the answers: what the engine works out and everyone reads. Nothing here imports the
// engine, so the engine can say what it answers with.

/** The map's colour theme. */
export type Theme = 'dark' | 'light';

/** A line's colour in each theme: an answer holds both, and what shows it picks the one for its theme. */
export type LineColor = Record<Theme, string>;

/**
 * One line's track in a sketch of the network: what is open today, or for a network never built, its
 * first plan's, drawn dashed.
 */
export type LineSketch = { line: LineId; color: LineColor; paths: LngLat[][]; dashed: boolean };

/** The network at a glance, for a picture of it (`NetworkFacts.sketch`): each line's track, and what frames it. */
export type NetworkSketch = {
  /** Each line's track, bottom first. */
  lines: LineSketch[];
  /** The box round that track, by the rule all track is framed by (`NetworkIndex.extentOf`); `null` for none. */
  extent: Bounds | null;
};

/** What is on the map. */
export type NetworkStats = { stations: number; km: number; lines: number };

/**
 * What a change does: a line's stretch opening, or back after a spell suspended; closing for good, or
 * suspended for a spell; a station opening on track already there, or back after a spell; closing on
 * it for good, or for a spell; a station renamed; lines drawn as their own.
 */
export type StepKind = 'open' | 'resume' | 'close' | 'suspend' | 'infill' | 'stationResume' | 'stationClose' | 'stationSuspend' | 'rename' | 'identity';

/**
 * What a change happened to, by its stations' ids: a stretch, from the station it starts at to the one
 * it ends at; a station; a station renamed; or lines redrawn, in the data's own words. Whoever shows it
 * names each station as they name stations, as it was called around the change (`NetworkFacts.namesAt`).
 */
export type ChangeSubject =
  | { kind: 'stretch'; from: StationId; to: StationId }
  | { kind: 'station'; station: StationId }
  | { kind: 'renamed'; station: StationId }
  | { kind: 'words'; text: string };

/**
 * A change in facts: what it does (`kind`), to what (`subject`), when, and what else is so of it; its
 * line, by name and in its colour. Whoever shows it says it (`core`'s `namedChangeOf`): its words, its
 * dates and how long it lasted, from `time`, `until` and `since`; its stations' names, from their ids.
 */
export type StepInfo = {
  kind: StepKind;
  /** Its date; `null` for a planned step, which has none. */
  time: number | null;
  /** What it happened to. */
  subject: ChangeSubject;
  /** An opening's: whether its line already ran before it, so it extends it rather than opening; `false` for any other change. */
  extension: boolean;
  /** A closure for a spell of a line's track: whether it leaves the line nothing open; `false` for any other change. */
  wholeLine: boolean;
  /** A closure for a spell's: the day trains return, its dates a span; `null` for one whose return is not dated, and for any other change. */
  until: number | null;
  /** A return's after a spell: the day it closed, how long it was closed counted from there; `null` for any other change. */
  since: number | null;
  /** A station's change's: the other lines it is on, as drawn then, after its first (`line`), by their names; none for a line's change. */
  alsoOn: LineNames[];
  color: LineColor;
  /** The line it is about, its colour's: a station's first, as drawn then. */
  line: LineId;
  /** That line's names (`LineNames`); how it is said, and which leads, is for whoever shows it. */
  lineNames: LineNames;
  /** That line's name where it is a code short enough for a badge in its colour (a letter and a number, a letter alone); `null` where it is a word. */
  badge: string | null;
  /** The stations this step opens, in the order they appear. */
  stations: StationId[];
};

/** One change in the timeline, for a list of changes: its facts and where it plays. */
export type ChangeInfo = StepInfo & {
  /** Its place in the history, the changes done before it: what the playheads (`before`, `after`) and `changeOnMap` take. */
  index: number;
};

/**
 * A change a station has of its own, as the map's card at the station shows it: it closes on lines
 * running through it, for good, or for a spell (back by `until`, `null` while nobody has said;
 * `brief` when back at the very next change); it comes back, closed since a day (on `time`, `null`
 * for a plan's return, undated); or it is renamed, the name it had read where `formerAt` says, its
 * change's own cursor and date, before the rename plays. A station opening has none, its name new on
 * the map; nor have a stretch's stations: theirs is a line's change. Whoever shows it says it.
 */
export type StationChange =
  | { kind: 'stationClose'; station: StationId }
  | { kind: 'stationSuspend'; station: StationId; time: number; until: number | null; brief: boolean }
  | { kind: 'stationResume'; station: StationId; time: number | null; since: number }
  | { kind: 'rename'; station: StationId; formerAt: { cursor: number; time: number } };

/** A line away from a station for a spell, as drawn at the moment, and the day it calls there again (`Infinity` while nobody has said). */
export type AwayLine = { line: LineId; until: number };

/**
 * What a station on the map is at a moment, where it is not simply served: closed for a spell, its
 * lines' trains away from its track or running through without calling (`passing`); some of its lines
 * away while the rest call (`partly`); or every line gone from it for good, since a day. Whoever shows
 * it says it.
 */
export type StationStatus = { kind: 'closed' | 'passing'; until: number } | { kind: 'partly'; away: AwayLine[] } | { kind: 'gone'; since: number };

/**
 * What a line is at a moment: open, some of its track at least; closed for a spell, all of it, its
 * trains back on `until` (`Infinity` while nobody has said); not open yet, a plan's line before its plan
 * plays among them; or gone for good, since the day the last of its track closed. Whoever shows it says it.
 */
export type LineStatus = { kind: 'open' } | { kind: 'closed'; until: number } | { kind: 'notYet' } | { kind: 'gone'; since: number };

/**
 * Something's names: in English, and in the network's other languages, by language code, those the
 * same as the English left out. Which leads, and how the others are written beside it, is for whoever
 * shows them. A station is given by its id in every answer; its names at a moment are one answer of
 * their own (`FactsAt.names`, `NetworkFacts.namesAt`), as a rename changes them.
 */
export type Names = {
  name: string;
  /** That name in the network's other languages. */
  otherNames: string[];
};

/**
 * A line's names: its own, short, in English (`name`: "Red"); how people say it, where that is not its own
 * name followed by the word for a line (an acronym, a brand, or a line that stands for those drawn as it,
 * said by its name alone); and its names in the network's other languages, in full as people say them
 * there. How it is said is for whoever shows it.
 */
export type LineNames = Names & {
  /** Its name as people say it, where that is not its own followed by the word for a line; `null` where it is. */
  fullName: string | null;
};

/** One line at a station, for a station panel. */
export type StationLineInfo = NamedLine & {
  /** When it first called here: its track here opening, or the station on it, if later (`infill`); `null` for a plan's, which has no date. */
  opened: number | null;
  /** When it stopped calling here, if it has. */
  closed?: number;
  /** Whether it calls here at the moment asked for: its track here open, the station open on it, and not closed for a spell. */
  calls: boolean;
};

/** A station, for a station panel. */
export type StationInfo = {
  id: StationId;
  /** When it opened: the day its first line called there, the earliest of its lines' (`lines`); `null` for a station only a plan's lines reach. */
  opened: number | null;
  lines: StationLineInfo[];
  /** The names it had before the date shown, oldest first. */
  formerNames: FormerNameInfo[];
  /** Stations to change to from here, on the date shown. */
  transfers: TransferInfo[];
};

/** A name a station had, with its names in other languages, and the day it changed. */
export type FormerNameInfo = Names & { until: number };

/** A line by its id, its names (`LineNames`), and its colours. */
export type NamedLine = LineNames & { id: LineId; color: LineColor };

/** A station to change to, and the lines it has on the date shown. */
export type TransferInfo = { id: StationId; lines: NamedLine[] };

/**
 * Something closed for a while at a moment, to come back (`suspended` in the format): a stretch of a
 * line's track its trains are away from, as far as they all return on one day, or a station a line
 * runs through without calling.
 */
export type ClosureInfo = {
  kind: 'track' | 'station';
  /** The line, as drawn at the moment. */
  line: NamedLine;
  /** The stations where the stretch's track ends, in its order; the station itself, for a station. */
  ends: StationId[];
  /** The first day without its trains. */
  since: number;
  /** The day they return; `null` while nobody has said. */
  until: number | null;
  /** None of the line's track is open: it runs nowhere until something comes back. */
  wholeLine: boolean;
};

/** A line, for a legend or toggles. */
export type LineInfo = LineNames & {
  id: LineId;
  network: NetworkId;
  networkName: string;
  color: LineColor;
  /** When it first opened as itself, as a timestamp; `null` for a line only a plan builds. */
  opened: number | null;
};

/** A station as a search lists it: on the map on the date shown. */
export type StationSummary = {
  id: StationId;
  /** How many lines call there, as drawn. */
  lines: number;
  /** The colours of the lines that call there, in line order, each once: lines sharing a colour show it once. */
  colors: LineColor[];
};

/** A line on the date shown, for a line's panel. */
export type LineDetails = LineInfo & {
  /** What it is on the date shown: open, closed for a spell, not open yet, or gone for good. */
  status: LineStatus;
  /** Its stops on the date shown. */
  stations: number;
  /** Its open track on the date shown, km. */
  km: number;
  /**
   * Its stops in the order it runs, as runs of track: the longest first, then each branch, whose
   * first stop is the station it leaves from. Empty when it is not open.
   */
  branches: StationId[][];
  /**
   * The other lines to be had at each of its stops, there or a transfer away, by the one rule of an
   * interchange (`FactsAt.interchanges`): those to change for, as drawn, those at the stop first, in the
   * network's order, then those a transfer away. A stop on it alone is left out.
   */
  interchanges: Partial<Record<StationId, NamedLine[]>>;
  /** The changes that are part of its story, by their position in the timeline (`ChangeInfo.index`). */
  changes: number[];
};

/** What a route is best at among the ways offered: arriving soonest, or changing least. */
export type RouteStrength = 'fastest' | 'fewest-changes';

/** One part of a route: a ride on a line from where it is boarded to where it is left, or a walk between two stations. */
export type RouteLegInfo =
  | {
      kind: 'ride';
      /** The line ridden. */
      line: NamedLine;
      /** Its stops, from the one boarded at to the one left at. */
      stops: StationId[];
      minutes: number;
      km: number;
    }
  | { kind: 'walk'; from: StationId; to: StationId; minutes: number };

/** How to get from one station to another on the date shown. */
export type RouteInfo = {
  from: StationId;
  to: StationId;
  legs: RouteLegInfo[];
  /** About how long it takes, changes and walks included. */
  minutes: number;
  /** How far it rides. */
  km: number;
  /** How many times it changes line. */
  changes: number;
  /** The track it rides, by segment: what a route overlay draws. */
  segments: SegmentId[][];
  /** What it is best at among the ways offered: none for a way that is neither, but another. */
  best: RouteStrength[];
};

/** A band of a reach: the stations reached within its minutes, after the band before's, in its colour. How it is said is for whoever shows it. */
export type ReachBand = {
  /** The most minutes in it; `null` for the last, which has no end. */
  upTo: number | null;
  color: string;
};

/** A station a reach gets to. */
export type ReachStation = { id: StationId; minutes: number; band: number };

/** How far one can get from a station on the date shown, and how long it takes. */
export type ReachInfo = {
  from: StationId;
  /** Every other station reached, soonest first. */
  stations: ReachStation[];
  /** The bands its stations are coloured in, soonest first. */
  bands: ReachBand[];
  /**
   * The track it colours: each segment open at the moment with a reached station at an end (the
   * start's included), in the band of its ends' mean time, or its one end's.
   */
  track: { segment: SegmentId; band: number }[];
};

/** A band of walking distance to the nearest station, nearest first: within its metres, after the band before's. How it is said is for whoever shows it. */
export type CoverageBand = {
  /** The most metres in it. */
  upTo: number;
  color: string;
};

/** How far from a station coverage counts, metres: a 5- to 25-minute walk, about, each a band's far edge. */
export type CoverageDistance = 400 | 800 | 1200 | 1600 | 2000;

/** A band, and how much of the city lies in it. */
export type CoverageShare = CoverageBand & {
  /** Of the city's area, 0..1. */
  share: number;
  km2: number;
};

/** How much of a city lies within walking distance of a station open on the date shown. */
export type CoverageInfo = {
  /** What the city's outline is: the county or the city limits its source names. */
  name: string;
  /** Where the outline comes from, as credited. */
  source: string;
  /** The city's area inside its outline. */
  km2: number;
  /** The headline: the share within this many metres. */
  metres: CoverageDistance;
  /** The share of the city within `metres` of a station, 0..1. */
  share: number;
  /** Each band, nearest first. */
  bands: CoverageShare[];
  /** What lies farther than every band. */
  beyond: { share: number; km2: number };
};

/** The grid's image corners, as MapLibre's image source takes them: top left, top right, bottom right, bottom left. */
export type GridCorners = [LngLat, LngLat, LngLat, LngLat];

/** A city's coverage at a moment, cell by cell: what a picture of it is drawn from. */
export type CoverageCells = {
  columns: number;
  rows: number;
  /** Where the cells lie: top left, top right, bottom right, bottom left. */
  corners: GridCorners;
  /** The bands, nearest first. */
  bands: CoverageBand[];
  /**
   * Each cell, row by row from the north: its band's place in `bands`; `bands.length` for the city
   * beyond every band; -1 outside its outline.
   */
  cells: Int8Array;
};

/**
 * What a city's coverage gains between two moments, cell by cell: the earlier moment's coverage, and
 * what only the later one reaches, how far each such cell is from its nearest station then.
 */
export type CoverageGain = {
  /** The coverage at the earlier moment. */
  before: CoverageCells;
  /**
   * Each cell within the distance of a station at the later moment and of none at the earlier: metres
   * to its nearest station at the later; `Infinity` for every other cell.
   */
  gained: Float32Array;
};

/** The share of a city within the headline distance of a station at the end of a year. */
export type CoverageYear = { year: number; share: number };

/** The network at the end of one year. */
export type YearStats = { year: number; stations: number; km: number; lines: number };

/** How many stations first opened in a decade. */
export type DecadeOpenings = { decade: number; stations: number };

/** The network year by year, how many stations opened in each decade, and the decade most did; `null` for a network never built. Plans have no date and are not in it. */
export type NetworkGrowth = { years: YearStats[]; decades: DecadeOpenings[]; busiest: DecadeOpenings | null };

/** The days a network's history spans, as UTC timestamps: the day it opened, and its last dated change's. */
export type HistorySpan = { from: number; to: number };

/** The network's records on the date shown, each list longest or oldest first. */
export type NetworkRecords = {
  /** The stations open longest, by the day each opened (`StationInfo.opened`), with its year. */
  oldest: { id: StationId; year: number }[];
  /** The stations most lines call at. */
  busiest: { id: StationId; lines: NamedLine[] }[];
  /** The longest lines. */
  longest: (NamedLine & { km: number })[];
};

/** A stop one along a line, and the end of the line that way. */
export type StopToward = {
  id: StationId;
  /** The last stop that way; `null` when it is that stop. */
  towards: StationId | null;
};

/** The stops either side of a station on a run of a line: none past an end. */
export type LineDirection = {
  previous: StopToward | null;
  next: StopToward | null;
};

/**
 * What a plan would add to its network, for its card: what the map grows by from the plan laid on the
 * network (`Playheads.laid`: every dated change done, what is closed with no return dated back) to built.
 */
export type PlanFacts = {
  /** Its new stations. */
  stations: number;
  /** Its new track, km. */
  km: number;
  /** The lines its sections build on, in the order they first come. */
  lines: NamedLine[];
};

/** One of a city's plans, for its card. */
export type PlanInfo = Names & {
  id: PlanId;
  status: PlanStatus;
  description?: string;
  /** What a video says over it as it plays, sentence by sentence (`Plan.narration`); none for nothing. */
  narration: string[];
  /** What a video says as it ends on it, over its end card, sentence by sentence (`Plan.closing`); none for nothing. */
  closing: string[];
  /** What it would add to the network. */
  facts: PlanFacts;
};

/** A network summed up, for a list of cities: its city's, the brands its lines run under, since when, and how much of it there is. */
export type NetworkSummary = {
  /** The city's name, as its network gives it. */
  name: string;
  /** Its country's English name, as its network gives it: its folder among the data is this as a slug. */
  country: string;
  /** The brands its lines run under. */
  networks: string[];
  /** The year its first line opened, or `null` for a network never built. */
  openedYear: number | null;
  /** Nothing built: its lines and stations are its first plan's. */
  planOnly: boolean;
  /** How many plans it has. */
  plans: number;
  /** How many lines run today, as the map counts them (or its first plan's, for a network never built). */
  lines: number;
  /** How many stations are open today (or its first plan's, for a network never built). */
  stations: number;
};

/**
 * A position in the network's history, as a video's playhead is one in the video: the changes done, the
 * clock, and how far the next change has been drawn. The same in 2D and 3D and at any speed, which change
 * only how fast it moves: the app's clock stands at one, and the map draws the one it is given. It means
 * something only to the facts it came from: what outlives them, as an address does, holds a `Moment`.
 */
export type Playhead = {
  /** Changes done, a plan's too: the sequence number, as exact as a day is not (many changes share one). */
  cursor: number;
  /**
   * The clock, as a UTC timestamp: in the years after the last change done, up to the next one's date;
   * a plan's change has none and plays at the end of the range.
   */
  time: number;
  /** How far the next change has been drawn, 0 to 1: 0 between changes. What is on the map is answered for the changes done; only its size (`FactsAt.stats`) counts the one drawn in part. */
  progress: number;
};

/**
 * A moment of a network's history that means the same whatever facts it is read against: a day, where a
 * cursor counts changes that hiding a line or editing a city shifts. What outlives one set of facts holds
 * this, not a `Playhead`: `Playheads.moment` gives one, `Playheads.atMoment` takes it back.
 */
export type Moment = {
  /** The day, as a UTC timestamp at its start; `null` for a plan's changes, which have no date. */
  day: number | null;
  /** How far through that day's changes, if not all of them are done: left out, they are. */
  partway?: {
    /** How many of them are done. */
    done: number;
    /** How far the next has been drawn, 0 to 1, to the hundredth (`Playheads.toHundredth`) in a link. */
    progress: number;
  };
};

/** What `NetworkFacts` is made with besides the network. */
export type NetworkFactsOptions = {
  /** One of the network's plans, built on it: its sections play after every dated change. */
  plan?: PlanId;
  /**
   * Its lines hidden, as if they were not there: by a line's id, or a network's for all its lines,
   * as an address gives them (those it does not have name nothing). Without them, those of its
   * networks hidden at first.
   */
  hidden?: readonly string[];
  /** Today, as a UTC timestamp at midnight: where the map opens, and where history ends. Defaults to the real today. */
  today?: number;
};

/** A network with the lines a person may show or hide, for a list to do it. */
export type NetworkChoice = {
  id: NetworkId;
  name: string;
  lines: (NamedLine & { shown: boolean })[];
};

/** A segment of track a reach colours, timed by its ends. */
export type ReachedSegment = { segment: SegmentId; minutes: number };
