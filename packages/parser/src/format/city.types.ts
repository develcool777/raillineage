import type { LngLat } from '@raillineage/utils/geometry.types';
import type { LineId, LoopWay, Mode, Names, NetworkId, PlanId, PlanSection, PlanStatus, PlanTrack, SegmentId, StationId, Transfer } from './network.types';

/**
 * A city's network as everything past the parser reads it: its file (`Network`) normalised once, the same
 * whoever reads it, in Node or in the browser (`readCity`, `fetchCity`). Each part is the file's, under the
 * file's name, with four differences: a date is a timestamp, the day's UTC midnight (`toTimestamp`); a part the
 * file may leave out is here, with its default (none of a list, `darkColor` the line's `color`), or `null` where
 * it has none; what the file says of hiding is resolved: each network lists its lines, and the lines hidden when
 * the city opens are named; and each segment has its id, which everything past the parser names it by.
 */

/** A family of lines run as one brand, as the city has it. */
export type CityNetworkInfo = {
  name: string;
  names: Names;
  /** Hidden when the city opens, until shown: its lines are in `City.hiddenAtFirst`. */
  hidden: boolean;
  /** Where the timeline starts while it shows, for one hidden at first that is older than the city; `null` for none of its own. */
  start: number | null;
  /** Its lines a person may show or hide: every one of the city's under it but those that are only drawn as (`pseudo`), in the city's order. */
  lines: LineId[];
};

/** Until `until`, the line is drawn and named as line `as`. */
export type CityLineAlias = {
  until: number;
  as: LineId;
  /** Shown when the line takes on its own identity. */
  text: string;
};

/** A line, as people know it. */
export type CityLine = {
  name: string;
  fullName: string | null;
  names: Names;
  network: NetworkId;
  mode: Mode;
  color: string;
  /** On dark backgrounds: its own, or `color` for a line with none. */
  darkColor: string;
  /** What it was drawn as, in the order they ended. */
  aliases: CityLineAlias[];
  pseudo: boolean;
  /** Which way round its loop its trains go; `null` where they go both ways. */
  way: LoopWay | null;
};

/** A name a station had until a date. */
export type CityFormerName = {
  name: string;
  names: Names;
  until: number;
};

/** A spell without trains, for a line to return from. */
export type CitySuspension = {
  /** The first day without them. */
  from: number;
  /** The day they returned; `null` while nobody has said when they will. */
  until: number | null;
};

/** A station. */
export type CityStation = {
  name: string;
  names: Names;
  coordinate: LngLat;
  /** The day it opened on each line already running through it. */
  infill: Record<LineId, number>;
  /** The day each line stopped calling while running through. */
  closed: Record<LineId, number>;
  /** Each line's spells running through without calling, oldest first. */
  suspended: Record<LineId, CitySuspension[]>;
  passes: LineId[];
  reverses: LineId[];
  /** Its earlier names, oldest first. */
  formerNames: CityFormerName[];
};

/** When a line opened, and if it did, closed, on a segment. */
export type CitySegmentLine = {
  open: number;
  close: number | null;
  /** Spells between `open` and `close` without trains, oldest first. */
  suspended: CitySuspension[];
};

/** The way between two adjacent stations, and its lines. */
export type CitySegment = {
  /** Its id: the file's, where two stations are joined by more than one, else its stations' (`segmentIdOf`). */
  id: SegmentId;
  stationA: StationId;
  stationB: StationId;
  /** From station A to station B. */
  coordinates: LngLat[];
  lines: Record<LineId, CitySegmentLine>;
  /** Its lines on each track, where they do not all share one; none where they do. */
  tracks: LineId[][];
};

/** A plan drawn up for the network, whatever became of it. */
export type CityPlan = {
  name: string;
  names: Names;
  status: PlanStatus;
  description: string | null;
  /** What a video says over it as it plays, sentence by sentence; none where it says nothing. */
  narration: string[];
  /** What a video says as it ends on it, sentence by sentence; none where it says nothing. */
  closing: string[];
  lines: Record<LineId, CityLine>;
  stations: Record<StationId, CityStation>;
  sections: PlanSection[];
  track: PlanTrack[];
  transfers: Transfer[];
};

/** A city's rail network and its history, as everything past the parser reads it. */
export type City = {
  meta: {
    city: string;
    country: string;
    /** Where the timeline starts. */
    start: number;
    /** The day its history is researched to. */
    built: number;
    attribution: string;
  };
  networks: Record<NetworkId, CityNetworkInfo>;
  lines: Record<LineId, CityLine>;
  stations: Record<StationId, CityStation>;
  segments: CitySegment[];
  /** Changes between stations that are not one station. */
  transfers: Transfer[];
  /** Its plans, by id: none is part of the network until chosen (`buildPlan`). */
  plans: Record<PlanId, CityPlan>;
  /** The lines hidden when the city opens, in its order: those of its networks hidden at first. */
  hiddenAtFirst: LineId[];
  /** How the videos' voice says the names its plans' words use, by the name as written there. */
  pronunciations: Record<string, string>;
};
