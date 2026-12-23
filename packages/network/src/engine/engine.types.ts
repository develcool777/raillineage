import type { LngLat } from '@raillineage/core/geometry.types';
import type { LineId, StationId } from '@raillineage/schema/network.types';

// The raw network as the renderer sees it (`NetworkEngine`): its track, the lines over it, the steps
// its history plays, and how an opening grows.

/** Direction of travel along a segment: 1 from station A to B, -1 from B to A. */
export type Travel = 1 | -1;

/** Track between two adjacent stations, with its geometry prepared for drawing part of it in either direction. */
export type TrackSegment = {
  /** Position in the network's segment list: a stable id. */
  index: number;
  stationA: StationId;
  stationB: StationId;
  /** From station A to station B. */
  coordinates: LngLat[];
  /** From station B to station A. */
  reversedCoordinates: LngLat[];
  /** Distance along `coordinates` to each point, km. */
  distances: number[];
  /** Distance along `reversedCoordinates` to each point, km. */
  reversedDistances: number[];
  lengthKm: number;
  /** Its lines on each track, where they do not all share one (`Segment.tracks`); none where they do. */
  tracks: readonly (readonly LineId[])[];
  /** The segment's direction along its route, consistent with its neighbours': see `orientation.utils.ts`. */
  travel: Travel;
};

/** One line running over one segment for one period, with its dates as timestamps. */
export type LineSegment = {
  segment: TrackSegment;
  line: LineId;
  /** When it opens; `Infinity` with no date: a plan's, or the period after a spell whose return nobody has dated. */
  opens: number;
  closes: number | null;
  /** The plan section that opens it, or `null` for a dated one. */
  section: number | null;
  /** The line's period here before this one, when it was suspended in between. */
  previous: LineSegment | null;
  /** The line's period here after this one, once it returns. */
  next: LineSegment | null;
};

/** What every step has. */
type StepBase = {
  /** Position in the timeline; also the cursor at which the step plays. */
  index: number;
  /** The step's date, as a UTC midnight timestamp; `Infinity` for a planned step, which has none. */
  time: number;
  /** It is a plan's: a section built, in the plan's order, or before them the return of what is closed with no return dated. After every dated step. */
  planned: boolean;
  /** What a video says as it plays: a plan line's sentences (`PlanSection.says`), on the first step its sections make; `null` for nothing. */
  says: string | null;
};

/** A connected stretch of one (effective) line opens. */
export type OpenStep = StepBase & { kind: 'open'; line: LineId; lineSegments: LineSegment[]; segments: TrackSegment[] };

/**
 * A spell's step, its suspension or its return: whether it is brief, its return the very next step, so
 * nothing else happens while it lasts and the two play as one moment (`markBriefSpells`).
 */
type SpellBase = {
  /** Its suspension and its return follow one another, nothing between them. */
  brief: boolean;
};

/**
 * A connected stretch of one line comes back after a spell suspended (`suspended` in the schema): its
 * line segments each the period after one that closed (`previous`), the earliest of those closing `since`.
 */
export type ResumeStep = StepBase & SpellBase & { kind: 'resume'; line: LineId; lineSegments: LineSegment[]; segments: TrackSegment[]; since: number };

/** One line's sections close for good. */
export type CloseStep = StepBase & { kind: 'close'; line: LineId; lineSegments: LineSegment[] };

/**
 * One line's sections suspended for a spell: each to come back (`next`), the whole of them back by
 * `until`, the latest of those returns (`Infinity` while one is not dated).
 */
export type SuspendStep = StepBase & SpellBase & { kind: 'suspend'; line: LineId; lineSegments: LineSegment[]; until: number };

/** A stretch of track that comes onto the map, or leaves it, as one front: what grows and retracts. */
export type StretchStep = OpenStep | ResumeStep | CloseStep | SuspendStep;

/** A station opens on track its lines already run over, for the first time. */
export type InfillStep = StepBase & { kind: 'infill'; station: StationId; lines: LineId[] };

/** A station opens again on its lines after a spell closed (`suspended` in the schema): the earliest of those closing `since`. */
export type StationResumeStep = StepBase & SpellBase & { kind: 'stationResume'; station: StationId; lines: LineId[]; since: number };

/** Lines stop calling at a station for good while still running through it. */
export type StationCloseStep = StepBase & { kind: 'stationClose'; station: StationId; lines: LineId[] };

/** Lines stop calling at a station for a spell while still running through it: back on every one of them by `until` (`Infinity` while one is not dated). */
export type StationSuspendStep = StepBase & SpellBase & { kind: 'stationSuspend'; station: StationId; lines: LineId[]; until: number };

/** A station takes a new name: what it was called the day before, and what it is called from the day. */
export type StationRename = { station: StationId };

/** A station takes a new name: each one renamed is a change of its own, so a city renaming many on one day has as many. */
export type RenameStep = StepBase & StationRename & { kind: 'rename' };

/**
 * A change a station has of its own, in words, as the map's card at the station says it: it closes on
 * lines running through it, for good or for a spell, or comes back, or it is renamed. A station opening
 * has none, its name new on the map; nor have a stretch's stations: theirs is a line's change, which its caption tells.
 */
export type StationChange = {
  station: StationId;
  kind: (StationResumeStep | StationCloseStep | StationSuspendStep | RenameStep)['kind'];
  /** What it does, as its card says it: "reopens after 11 years", "closes until 1926", "renamed". */
  said: string;
  /**
   * Where the name it had is read, renamed: its step's own cursor and date, before the rename plays
   * (`StationNames.ofStation`); `null` for any other change.
   */
  formerAt: { cursor: number; time: number } | null;
};

/** Lines stop being drawn as another line (a branch becoming its own line, one line splitting into several). */
export type IdentityStep = StepBase & { kind: 'identity'; lines: LineId[]; text: string };

/**
 * One thing that happens, played on its own. Several steps can share a date: they play one after
 * another while the clock waits on that date. A spell, a section or a station closed for a while, is
 * two of them: its suspension, which knows when it comes back, and its return, which knows since when;
 * brief, when nothing happens between them.
 */
export type Step = StretchStep | InfillStep | StationResumeStep | StationCloseStep | StationSuspendStep | RenameStep | IdentityStep;

/** How one segment of a growing stretch draws. */
export type SegmentPlan = {
  segment: TrackSegment;
  /** Draws from station A towards B (else from B towards A). */
  fromStationA: boolean;
  /** How far the growth front has travelled, km, when this segment starts drawing. */
  startKm: number;
};

/** How a stretch of new track grows. */
export type Growth = {
  plans: SegmentPlan[];
  /** How far the growth front travels in all. */
  totalKm: number;
  /**
   * Every station of the stretch in the order the front reaches it; `isNew` if it opens with it: not
   * on the map before, and a line of the stretch calls there once it plays (track only passing a
   * station that opens later is no new station).
   */
  reach: { station: StationId; km: number; isNew: boolean }[];
};

/**
 * A stretch of time a line is left out, as timestamps: the years it was drawn as a line hidden. Its
 * runs are cut there, each side a run of its own, never one suspended and back.
 */
export type LineGap = { from: number; until: number };

/**
 * A stretch of a line's track its trains are away from for a spell, together: connected, and back on
 * one day. A line drawn as another is that line.
 */
export type SpellStretch = {
  /** The line, as drawn when asked. */
  line: LineId;
  lineSegments: LineSegment[];
  /** The first day without its trains, the soonest of its track's. */
  since: number;
  /** The day they are back; `Infinity` while nobody has said. */
  until: number;
};

/** A line away from a station for a spell, as drawn at the moment, and the day it calls there again (`Infinity` while nobody has said). */
export type AwayLine = { line: LineId; until: number };

/**
 * What a station on the map is at a moment, where it is not simply served: closed for a spell, its
 * lines' trains away from its track or running through without calling (`passing`); some of its lines
 * away while the rest call (`partly`); or every line gone from it for good, since a day.
 */
export type StationStatus = { kind: 'closed' | 'passing'; until: number } | { kind: 'partly'; away: AwayLine[] } | { kind: 'gone'; since: number };
