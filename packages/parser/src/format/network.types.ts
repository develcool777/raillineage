import type { Brand } from '@raillineage/utils/brand.types';
import type { IsoDate } from '@raillineage/utils/date.types';
import type { LngLat } from '@raillineage/utils/geometry.types';

/**
 * The network format: what a city's file holds, curated by hand, as it is written. The parser alone reads
 * it so: everything past it reads the city it makes of it, normalised (`City`, `city.types.ts`).
 *
 * Dates are ISO `YYYY-MM-DD` strings. Coordinates are `[longitude, latitude]`.
 */

/** A station's id, its key in `stations`: only a string checked to be one is (`parseCity`, a station looked up). */
export type StationId = Brand<string, 'StationId'>;

/** A line's id, its key in `lines`: only a string checked to be one is (`parseCity`, a line looked up). */
export type LineId = Brand<string, 'LineId'>;

/** A network's id, its key in `networks`: a family of lines run as one brand. */
export type NetworkId = Brand<string, 'NetworkId'>;

/** A plan's id, its key in `plans`. */
export type PlanId = Brand<string, 'PlanId'>;

/**
 * A segment's id, what everything past the parser names a stretch of track by: its two stations'
 * (`segmentIdOf`), or its own where two stations are joined by more than one (`Segment.id`).
 */
export type SegmentId = Brand<string, 'SegmentId'>;

/**
 * Names in languages other than English, by BCP 47 language code (`uk`, `pt-BR`). The English name
 * is the thing's `name`; a language without an entry falls back to it.
 */
export type Names = Record<string, string>;

/** What kind of railway a line is: decides how it is classified and counted, not how it is drawn. */
export type Mode = 'metro' | 'light-metro' | 'tram' | 'suburban-rail' | 'rail' | 'cable';

/** Which way round a loop a line's trains go, seen on the map. */
export type LoopWay = 'clockwise' | 'anticlockwise';

/** A family of lines run as one brand. */
export type NetworkInfo = {
  name: string;
  names?: Names;
  /**
   * Part of the city, but hidden when it opens, until shown: a network beside the city's own, as
   * main-line suburban trains are beside a metro. Hidden, as any line can be, it is as if it were not there.
   */
  hidden?: boolean;
  /** A network hidden at first that is older than the city's own: where the timeline starts while it shows, before the city's `start`. */
  start?: IsoDate;
};

/** Until `until`, the line is drawn and named as line `as`: a branch shown as its parent line until it became its own. */
export type LineAlias = {
  until: IsoDate;
  as: LineId;
  /** Shown when the line takes on its own identity. */
  text: string;
};

/** A line, as people know it. */
export type Line = {
  /** Its English name, short: the line's own, which the app shows followed by "line". */
  name: string;
  /** Its name as people say it, where "<name> line" is not: an acronym, a brand. */
  fullName?: string;
  /** Its name in other languages, in full as people say it there, "line" and all. */
  names?: Names;
  network: NetworkId;
  mode: Mode;
  color: string;
  /** Used on dark backgrounds where `color` would disappear (a black line). */
  darkColor?: string;
  /** What it was drawn as, in the order they ended (the parser checks). */
  aliases?: LineAlias[];
  /** Exists only as an alias target: never toggled or listed on its own. */
  pseudo?: boolean;
  /** Its trains go only this way round its loop: a line that is one direction of a circle, another line being the other. Left out, a loop runs both ways. */
  way?: LoopWay;
};

/** A name a station had until a date. */
export type FormerName = {
  name: string;
  names?: Names;
  until: IsoDate;
};

/** A station. */
export type Station = {
  /** Its name today, or when it closed. */
  name: string;
  /** That name in other languages. */
  names?: Names;
  coordinate: LngLat;
  /** Lines this station opened on after the line was already running through it: line id to date. */
  infill?: Record<LineId, IsoDate>;
  /** Lines that stopped calling here while still running through: line id to date. */
  closed?: Record<LineId, IsoDate>;
  /** Spells a line ran through here without calling, the station closed for a while: line id to its spells, oldest first. */
  suspended?: Record<LineId, Suspension[]>;
  /** Lines that run through here and never call: a line's fast track beside another's stopping one. */
  passes?: LineId[];
  /** Lines whose trains end here and go back the way they came, from two directions: their track may turn back at it. */
  reverses?: LineId[];
  /** Its earlier names, oldest first. */
  formerNames?: FormerName[];
};

/** A spell without trains, for a line to return from: over a segment, or calling at a station. */
export type Suspension = {
  /** The first day without them. */
  from: IsoDate;
  /** The day they returned; left out while nobody has said when they will, which only the last spell may be. */
  until?: IsoDate;
};

/** When a line opened, and if it did, closed, on a segment. */
export type SegmentLine = {
  open: IsoDate;
  close?: IsoDate;
  /** Spells between `open` and `close` without trains, oldest first. */
  suspended?: Suspension[];
};

/**
 * The way between two adjacent stations, and its lines: on one track, unless it says which run on
 * tracks of their own beside each other (`tracks`). Either way drawn as one, its lines side by side.
 */
export type Segment = {
  /**
   * Its id, only where another stretch joins the same two stations (a line's tunnels of its own), which
   * do not tell them apart; every other is known by its stations.
   */
  id?: SegmentId;
  stationA: StationId;
  stationB: StationId;
  /** From station A to station B. */
  coordinates: LngLat[];
  lines: Record<LineId, SegmentLine>;
  /**
   * Its lines on each track, where they do not all share one: a group a track (a pair, one each way),
   * each of its lines in one. Left out, every line runs on the same track, its trains timed round one
   * another's.
   */
  tracks?: LineId[][];
};

/** Two stations, each its own stop with its own name, that passengers change between. */
export type Transfer = {
  stationA: StationId;
  stationB: StationId;
};

/** A stretch of line a plan builds, through its stations in order. */
export type PlanSection = {
  line: LineId;
  /**
   * Station ids: the network's or the plan's. A new station between two neighbours on the line's
   * track stands on that track; anywhere else, the section runs from station to station over the
   * plan's track between them (`Plan.track`), straight where it has none.
   */
  stations: StationId[];
};

/**
 * Where a plan's new track runs between two stations a section links: over a bridge, round a curve. As
 * a segment's, from station A to station B, held to the same: its ends on its stations, no turn
 * sharper than its trains can.
 */
export type PlanTrack = {
  stationA: StationId;
  stationB: StationId;
  /** From station A to station B. */
  coordinates: LngLat[];
};

/**
 * How far a plan got: being built; adopted by the city; proposed by an official body but not
 * adopted; an unofficial concept; or dropped, never to be built.
 */
export type PlanStatus = 'under-construction' | 'planned' | 'proposed' | 'concept' | 'abandoned';

/**
 * A plan drawn up for the network, whatever became of it (its `status`): lines and stations it would add, and the sections it would build,
 * in the order they are built. Undated: its order is all the time it has (see `buildPlan`).
 */
export type Plan = {
  name: string;
  names?: Names;
  status: PlanStatus;
  /** What it is, who drew it up and how far it got: shown on its card. */
  description?: string;
  /**
   * What a video says over it as it plays, in English, sentence by sentence, one after another from its
   * start: the plan as a whole, who drew it up and how far it got, where its lines run and what for; the
   * city's plan as it was planned, a concept's as we draw it, never the one for the other.
   */
  narration?: string[];
  /**
   * What a video says as it ends on it, over its end card, in English, sentence by sentence, one after
   * another as the card comes in: what building it would take and what it would reach. The card's figures
   * roll in one after another as it is said, the last as its last word does, so it says them in the
   * card's order: its lines, stations and track, then how much of the city it reaches.
   */
  closing?: string[];
  lines?: Record<LineId, Line>;
  stations?: Record<StationId, Station>;
  sections: PlanSection[];
  /** Where its new track runs, between stations its sections link with no track yet; straight between any others. */
  track?: PlanTrack[];
  transfers?: Transfer[];
};

/** A city's rail network and its history. */
export type Network = {
  meta: {
    city: string;
    /** Its country, as a list of cities shows it; its folder in `cities/` is this in lower case, hyphenated. */
    country: string;
    /** Where the timeline starts. */
    start: IsoDate;
    built: IsoDate;
    attribution: string;
  };
  networks: Record<NetworkId, NetworkInfo>;
  lines: Record<LineId, Line>;
  stations: Record<StationId, Station>;
  segments: Segment[];
  /** Changes between stations that are not one station: drawn linked, wherever both are open. */
  transfers?: Transfer[];
  /** Its plans, by id: none is part of the network until chosen (see `buildPlan`). */
  plans?: Record<PlanId, Plan>;
  /**
   * How the videos' voice says the names its plans' words use (`Plan.narration`, `Plan.closing`), by the name as
   * written there: in the voice's own phonemes, an English speaker's sounds for the city's own word
   * (`Gocław`: `ɡˈɔtswɑf`). A name not here is read as English is.
   */
  pronunciations?: Record<string, string>;
};
