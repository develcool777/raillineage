import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import type { StationStatus } from './facts.types';

// The network as the map draws it at a moment, in facts: what is on the map and what each piece of it
// is, for the map to make features of. Nothing here imports the engine, as with every answer's shape.

/**
 * Who a line is at a moment, as the map draws it: the line it is drawn as (`LineAlias`), and, while the
 * change playing draws it as its own, the one it was drawn as, its colour blending from that one's.
 */
export type LineIdentity = { id: LineId; previousId?: LineId };

/**
 * A moment as the map draws it (`Scene`): the changes done, and whether the next, the change at the
 * cursor, has its say over the map under it yet as it plays: its track making room, or leaving, or its
 * lines drawn as their own. When it starts to is the map's, which plays it; what it does is the scene's.
 */
export type SceneMoment = {
  /** The changes done (`Playhead.cursor`). */
  cursor: number;
  /** The change at the cursor has its say over the map. */
  stepping: boolean;
};

/**
 * What a line's track on a segment is at a moment: open, built or a plan's; away for a spell, its trains
 * to come back; or gone for good.
 */
export type TrackState = 'open' | 'planned' | 'paused' | 'gone';

/**
 * A line's track on a segment as the map draws it at a moment: each line once a segment in each state,
 * however many of the lines drawn as it run there; track gone once a segment, where no line is drawn.
 */
export type SceneTrack = {
  /** The segment's id. */
  segment: SegmentId;
  /** The line, as drawn; for track gone, the first line gone from it. */
  line: LineIdentity;
  state: TrackState;
};

/** A station on the map at a moment: served, or out of service for a spell, kept for its lines to call again. */
export type SceneStation = {
  /** The lines calling there, as drawn, each once, in the network's order. */
  lines: LineIdentity[];
  /** The lines away from it for a spell, not calling, to call there again, as drawn, each once, in the network's order. */
  away: LineIdentity[];
  /** Only a plan's track reaches it. */
  planned: boolean;
  /** Every line calling there is one the change playing takes from the network: it goes with them. */
  closing: boolean;
  /** More than one line is to be had there, of its own, calling or away, or a change away at a station it has a transfer to: it is an interchange. */
  interchange: boolean;
};

/** A station on track gone for good that a line of it called at, and none calls at now nor will again. */
export type GoneStation = {
  station: StationId;
  /** One of the lines it was on, as drawn. */
  line: LineIdentity;
};

/** A stretch of a line's track closed for a spell, or closing for one as the change playing takes it: its pill, said once for it. */
export type SceneClosure = {
  /** The line, as drawn. */
  line: LineIdentity;
  /** The day its trains are back; `Infinity` while nobody has said. */
  until: number;
  /** Where its pill goes: half way along the segment the middle of its longest run falls on, between two stations, so it covers none. */
  at: LngLat;
  /** The change playing starts or ends its spell: its marks show as the change does. */
  stepping: boolean;
};

/** A line away for a spell from a station the rest of whose lines call: its pause badge, beside the station on the side its track leaves it. */
export type SceneBadge = {
  station: StationId;
  /** The line away, as drawn. */
  line: LineIdentity;
  /** The station's point on the line's track. */
  at: LngLat;
  /** The way the track leaves the station, a unit on the ground: east, then north. */
  way: [number, number];
  /** The change playing starts or ends its spell: its marks show as the change does. */
  stepping: boolean;
};

/**
 * The network as the map draws it at a moment (`SceneMoment`), in facts: each line's track on each
 * segment and what it is, the lines side by side there, each station on the map and what it is, the
 * transfers between them, and what is closed for a spell, with where its marks go. Worked out once a
 * moment (`NetworkFacts.scene`); the colours, the words and the features are the map's.
 */
export type Scene = {
  /**
   * The lines side by side on each segment, by its id, as drawn, in the network's order: those open,
   * those away for a spell, whose track keeps its place, and those the change playing brings, which
   * the rest make room for.
   */
  sideBySide: ReadonlyMap<SegmentId, readonly LineId[]>;
  /**
   * Who each line the network names is at the moment, those only drawn as (`pseudo`) among them: the
   * one rule its track, its stations and whatever else of it is drawn go by, the line it is drawn as,
   * and, while the change playing draws lines as their own, the one it was.
   */
  identities: ReadonlyMap<LineId, LineIdentity>;
  /** Each line's track on each segment, in the network's order, and track gone after. */
  track: readonly SceneTrack[];
  /** The stations on the map: those served, in the order the network's track reaches them, then those out of service. */
  stations: ReadonlyMap<StationId, SceneStation>;
  /** The stations on track gone for good that no line calls at now nor will again, or that the change playing takes off the map. */
  gone: readonly GoneStation[];
  /**
   * What each station on the map, out of service or gone is, where it is not simply served: as the
   * change playing leaves the network, once it takes track from it.
   */
  statuses: ReadonlyMap<StationId, StationStatus>;
  /** The transfers with both stations served, each once. */
  transfers: readonly (readonly [StationId, StationId])[];
  /** Each stretch of a line's track closed for a spell: as far as its trains return on one day. */
  closures: readonly SceneClosure[];
  /** Each line away from a station the rest of whose lines call. */
  badges: readonly SceneBadge[];
};
