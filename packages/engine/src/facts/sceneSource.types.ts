import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import type { LineSegment } from '../engine/engine.types';
import type { NetworkIndex } from '../engine/index.service';
import type { Timeline } from '../engine/timeline.service';
import type { LineIdentity, SceneTrack } from './scene.types';

/** What the change at a moment does to the map under it, once it has its say (`SceneMoment.stepping`). */
export type SceneChange = {
  /** Track an opening or a return brings: what is on the map makes room beside it before it draws in. */
  brings: ReadonlySet<LineSegment>;
  /** Track a closure or a suspension takes from the network: gone or paused under it, its stations kept only by other lines. */
  takes: ReadonlySet<LineSegment>;
  /** Track away for the spell it starts or ends: a suspension's own, or what a return comes back to; the marks on it are the change's. */
  pausing: ReadonlySet<LineSegment>;
  /** It draws lines as their own (an identity change): each counts as its new self, its colour blending from the old. */
  redraws: boolean;
};

/** What a scene is worked out from: the network, its history, the moment, and the change's say at it. */
export type SceneSource = {
  index: NetworkIndex;
  timeline: Timeline;
  /** The changes done. */
  cursor: number;
  change: SceneChange;
  /** Each line as drawn at the moment. */
  identities: ReadonlyMap<LineId, LineIdentity>;
};

/** The stations a scene gathers as it walks the network's track. */
export type StationsFound = {
  /** Each station a line calls at, and those lines, as drawn, by id. */
  calling: Map<StationId, Map<LineId, LineIdentity>>;
  /** Stations a line calls at that the change playing leaves in the network. */
  staying: Set<StationId>;
  /** Stations built track reaches, not only a plan's. */
  built: Set<StationId>;
  /** Stations a line will call at again after a spell, and those lines, whether or not another calls now. */
  resting: Map<StationId, Map<LineId, LineIdentity>>;
};

/** The network's track walked for a scene: each line's on each segment, what is away, and the stations found. */
export type TrackWalked = {
  /** Each line's track drawn open, a plan's or paused, in the network's order. */
  track: SceneTrack[];
  /** The line segments away for a spell, as the stretches closed are cut from. */
  away: LineSegment[];
  /** The stations found on it. */
  found: StationsFound;
  /** Whether a line is drawn on a segment, open or paused, by its id. */
  drawn: (segment: SegmentId) => boolean;
};
