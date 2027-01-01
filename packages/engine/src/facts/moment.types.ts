import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { IsoDate } from '@raillineage/utils/date.types';
import type { NetworkIndex } from '../engine/index.service';
import type { Playheads } from '../engine/playheads.service';
import type { Timeline } from '../engine/timeline.service';
import type { RouteFinder } from '../route/finder.service';
import type { TrainService } from '../trains/trains.service';
import type { NetworkStats } from './facts.types';
import type { Scene, SceneMoment } from './scene.types';

/** What the answers at a moment draw on: the network, its history, and the search over it. */
export type MomentSource = {
  index: NetworkIndex;
  timeline: Timeline;
  playheads: Playheads;
  finder: RouteFinder;
  /** The network's size at a cursor. */
  statsAt: (cursor: number) => NetworkStats;
  /** The trains the network runs at a cursor. */
  trains: (cursor: number) => TrainService;
  /** The day each station opened (`stationOpenings`), worked out the first time it is asked for. */
  openings: () => ReadonlyMap<StationId, number>;
  /** The network as the map draws it at a moment, kept for the moments last asked for (`NetworkFacts.scene`). */
  scene: (moment: SceneMoment) => Scene;
};

/** What the records are worked out from: the network, its history, and the day each station opened. */
export type RecordsSource = Pick<MomentSource, 'index' | 'timeline'> & { openings: ReadonlyMap<StationId, number> };

/** A line's dates at a station, for the line the map draws it as at the moment. */
export type DatedLine = {
  drawn: LineId;
  /** When it first called here (`callDatesAt`); `null` for a plan's, which has no date. */
  opened: IsoDate | null;
  /** When it closed here, if it has. */
  closed: IsoDate | undefined;
};
