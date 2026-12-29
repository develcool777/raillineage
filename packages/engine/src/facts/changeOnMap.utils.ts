import type { LineId, SegmentId, StationId } from '@raillineage/parser/network.types';
import { stationChangesOf } from '../engine/changes.utils.ts';
import type { Step, StretchStep } from '../engine/engine.types';
import type { Growth, SegmentPlan } from '../engine/growth.types';
import type { NetworkIndex } from '../engine/index.service';
import type { Timeline } from '../engine/timeline.service';
import type { ChangeOnMap, ChangeStretch, StretchSegment, StretchStation } from './changeOnMap.types';

// A change as the map plays it: the one place it is worked out, what it opens, closes or changes, and how
// its front runs over its track, for the map to time and draw.

/**
 * Adds a line to those somewhere, unless it is there already.
 *
 * @param lines - The lines, by where they are.
 * @param key - Where.
 * @param line - The line, as drawn.
 */
const addOnce = <Key>(lines: Map<Key, LineId[]>, key: Key, line: LineId): void => {
  const here = lines.get(key) ?? [];
  if (!here.includes(line)) here.push(line);
  lines.set(key, here);
};

/**
 * Where a segment's growth starts and ends: the station it grows from, and the other.
 *
 * @param plan - The segment's plan.
 * @returns Its first and last station.
 */
const endsOf = (plan: SegmentPlan): [StationId, StationId] =>
  plan.fromStationA ? [plan.segment.stationA, plan.segment.stationB] : [plan.segment.stationB, plan.segment.stationA];

/**
 * The one way through a stretch a camera follows: from where it starts growing, segment after
 * segment, each starting where the one before ended, as long a way as there is. A branch off it
 * grows beside it; the camera keeps to this.
 *
 * @param plans - The stretch's segments, as they grow.
 * @returns The segments of the way, in order.
 */
const mainPathOf = (plans: readonly SegmentPlan[]): SegmentPlan[] => {
  let first: SegmentPlan | undefined;
  for (const plan of plans) if (!first || plan.startKm < first.startKm) first = plan;
  if (!first) return [];
  const path = [first];
  // The longest segment going on from where one ends; never one already on the way.
  const after = (plan: SegmentPlan) =>
    plans
      .filter(other => !path.includes(other) && endsOf(other)[0] === endsOf(plan)[1] && Math.abs(other.startKm - plan.startKm - plan.segment.lengthKm) < 1e-6)
      .toSorted((one, other) => other.segment.lengthKm - one.segment.lengthKm)[0];
  let next = after(first);
  while (next) {
    path.push(next);
    next = after(next);
  }
  return path;
};

/**
 * The transfers a stretch links as its front reaches them: from each station it brings a line to, in
 * the order it gets there, to each one it has a transfer to that is served, or that it brings a line to
 * too; the pair not linked already, both of them served. Each pair once: from the first of the two, or
 * from the one it brings a line to if only it is.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param stations - The stretch's stations, in the order the front gets to them.
 * @param cursor - The cursor it plays at.
 * @returns The pairs.
 */
const transfersOf = (index: NetworkIndex, timeline: Timeline, stations: readonly StretchStation[], cursor: number): [StationId, StationId][] => {
  const brought = new Set(stations.filter(({ lines }) => lines.length > 0).map(({ station }) => station));
  const served = (station: StationId) => index.lineSegmentsAt(station).some(lineSegment => timeline.callsAt(lineSegment, station, cursor));
  const transfers: [StationId, StationId][] = [];
  for (const station of brought)
    for (const other of index.transfersAt(station)) {
      const linked = served(station) && served(other);
      if (linked || !(served(other) || brought.has(other)) || (brought.has(other) && other < station)) continue;
      transfers.push([station, other]);
    }
  return transfers;
};

/**
 * A stretch as its front runs: its segments, each with the lines drawn on it, the way a camera follows,
 * its stations in the order the front gets to them, each with the lines calling there as it plays, and
 * the transfers it links. Its lines are drawn as they are while it plays, none of them changing colour.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param step - The change.
 * @param growth - How it grows (`Growths.growthOf`), or, a closure, would from the network that stays (`retreatOf`).
 * @returns The stretch.
 */
const stretchOf = (index: NetworkIndex, timeline: Timeline, step: StretchStep, growth: Growth): ChangeStretch => {
  const cursor = step.index;
  const onSegment = new Map<SegmentId, LineId[]>();
  const calling = new Map<StationId, LineId[]>();
  for (const { segment, line } of step.lineSegments) {
    const drawn = timeline.drawnAs(line, cursor);
    addOnce(onSegment, segment.id, drawn);
    for (const station of [segment.stationA, segment.stationB]) if (timeline.servesStation(station, line, cursor)) addOnce(calling, station, drawn);
  }
  const segments = new Map<SegmentPlan, StretchSegment>(
    growth.plans.map(plan => [
      plan,
      { segment: plan.segment.id, fromStationA: plan.fromStationA, startKm: plan.startKm, lines: onSegment.get(plan.segment.id) ?? [] },
    ]),
  );
  const stations = growth.reach.map(({ station, km, isNew }) => ({ station, km, stop: isNew, lines: calling.get(station) ?? [] }));
  const opens = step.kind === 'open' || step.kind === 'resume';
  return {
    segments: [...segments.values()],
    totalKm: growth.totalKm,
    stations,
    path: mainPathOf(growth.plans).flatMap(plan => segments.get(plan) ?? []),
    planned: step.lineSegments.some(lineSegment => lineSegment.section !== null),
    transfers: opens ? transfersOf(index, timeline, stations, cursor) : [],
  };
};

/**
 * The lines that call at a station once a change has played that opens it on them, or brings it back,
 * as drawn then, each once.
 *
 * @param timeline - Its history.
 * @param station - The station.
 * @param lines - The change's lines.
 * @param cursor - The cursor it plays at.
 * @returns The lines.
 */
const callingAfter = (timeline: Timeline, station: StationId, lines: readonly LineId[], cursor: number): LineId[] => [
  ...new Set(lines.filter(line => timeline.servesStation(station, line, cursor + 1)).map(line => timeline.drawnAs(line, cursor + 1))),
];

/**
 * Whether a station that lines stop calling at stays served as they do: by the lines themselves, not as
 * drawn, as a line drawn as a closing one may still call there.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param station - The station.
 * @param lines - The lines that stop calling there.
 * @param cursor - The cursor it plays at.
 * @returns Whether another line still calls there.
 */
const staysServedAt = (index: NetworkIndex, timeline: Timeline, station: StationId, lines: readonly LineId[], cursor: number): boolean =>
  index.lineSegmentsAt(station).some(lineSegment => !lines.includes(lineSegment.line) && timeline.callsAt(lineSegment, station, cursor));

/**
 * The track of lines taking their own colour that is on the map as they do: not track they open later,
 * nor have left.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param lines - The lines.
 * @param cursor - The cursor it plays at.
 * @returns Its segments' ids, each once.
 */
const trackOnMap = (index: NetworkIndex, timeline: Timeline, lines: readonly LineId[], cursor: number): SegmentId[] => [
  ...new Set(
    index.lineSegments.filter(lineSegment => lines.includes(lineSegment.line) && timeline.isOpen(lineSegment, cursor)).map(({ segment }) => segment.id),
  ),
];

/**
 * A change as the map plays it: a stretch's, by how its front runs (an opening grows out of the network,
 * a closure is its stretch as it would grow from the network that stays); a station's, by the lines
 * calling there once it opens, or whether another line keeps it served as it closes; a rename's, by its
 * station; lines taking their own colour, by their track on the map.
 *
 * @param index - The network, indexed.
 * @param timeline - Its history.
 * @param step - The change.
 * @returns The change on the map.
 */
export const changeOnMapOf = (index: NetworkIndex, timeline: Timeline, step: Step): ChangeOnMap => {
  const base = { index: step.index, brief: 'brief' in step && step.brief, stationChanges: stationChangesOf(step) };
  switch (step.kind) {
    case 'open':
    case 'resume': {
      return { ...base, kind: step.kind, stretch: stretchOf(index, timeline, step, timeline.growths.growthOf(step)) };
    }
    case 'close':
    case 'suspend': {
      return { ...base, kind: step.kind, stretch: stretchOf(index, timeline, step, timeline.growths.retreatOf(step)) };
    }
    case 'infill':
    case 'stationResume': {
      return { ...base, kind: step.kind, station: step.station, lines: callingAfter(timeline, step.station, step.lines, step.index) };
    }
    case 'stationClose':
    case 'stationSuspend': {
      return { ...base, kind: step.kind, station: step.station, staysServed: staysServedAt(index, timeline, step.station, step.lines, step.index) };
    }
    case 'rename': {
      return { ...base, kind: step.kind, station: step.station };
    }
    case 'identity': {
      return { ...base, kind: step.kind, track: trackOnMap(index, timeline, step.lines, step.index) };
    }
  }
};
