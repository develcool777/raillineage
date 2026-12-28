import type { LineId, StationId } from '@raillineage/parser/network.types';
import { pushTo } from '@raillineage/utils/collection.utils';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { distanceKm } from '@raillineage/utils/geometry.utils';
import { required } from '@raillineage/utils/required.utils';
import type { LineSegment, Step, TrackSegment } from './engine.types';
import type { Growth } from './growth.types';

/**
 * Splits one day's openings, or closures, for one line into connected stretches, nearest the
 * network's centre first. Each stretch plays as its own step.
 *
 * @param lineSegments - The line segments opening or closing.
 * @param coordOf - Where a station is.
 * @param centre - The network's centre.
 * @param cutAt - Stations that join nothing: track meeting at one is two stretches.
 * @returns The stretches.
 */
export const connectedStretches = (
  lineSegments: LineSegment[],
  coordOf: (station: StationId) => LngLat,
  centre: LngLat,
  cutAt: ReadonlySet<StationId> = new Set(),
): LineSegment[][] => {
  const bySegment = new Map<TrackSegment, LineSegment[]>();
  for (const lineSegment of lineSegments) pushTo(bySegment, lineSegment.segment, lineSegment);
  const segmentsAt = new Map<StationId, TrackSegment[]>();
  for (const segment of bySegment.keys()) for (const station of [segment.stationA, segment.stationB]) pushTo(segmentsAt, station, segment);

  const seen = new Set<TrackSegment>();
  const stretches: Stretch[] = [];
  for (const start of bySegment.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    stretches.push(collectStretch(start, bySegment, segmentsAt, seen, cutAt, station => distanceKm(coordOf(station), centre)));
  }
  return stretches.toSorted((first, second) => first.distanceToCentre - second.distanceToCentre).map(stretch => stretch.lineSegments);
};

/** A connected stretch's line segments, and how near it comes to the network's centre. */
type Stretch = { lineSegments: LineSegment[]; distanceToCentre: number };

/**
 * Collects the stretch a segment belongs to: every segment joined to it, station by station.
 *
 * @param start - A segment of the stretch, already seen.
 * @param bySegment - The line segments on each segment.
 * @param segmentsAt - Segments by station.
 * @param seen - Segments already in a stretch; extended with every segment collected.
 * @param cutAt - Stations that join nothing.
 * @param distanceToCentreOf - How far a station is from the network's centre.
 * @returns The stretch's line segments, and its station nearest the centre's distance.
 */
const collectStretch = (
  start: TrackSegment,
  bySegment: Map<TrackSegment, LineSegment[]>,
  segmentsAt: Map<StationId, TrackSegment[]>,
  seen: Set<TrackSegment>,
  cutAt: ReadonlySet<StationId>,
  distanceToCentreOf: (station: StationId) => number,
): Stretch => {
  const queue = [start];
  const lineSegments: LineSegment[] = [];
  let distanceToCentre = Infinity;
  for (let segment = queue.pop(); segment; segment = queue.pop()) {
    lineSegments.push(...required(bySegment.get(segment), "a segment's line segments"));
    for (const station of [segment.stationA, segment.stationB]) {
      distanceToCentre = Math.min(distanceToCentre, distanceToCentreOf(station));
      if (cutAt.has(station)) continue;
      for (const next of required(segmentsAt.get(station), `segments at ${station}`)) {
        if (seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return { lineSegments, distanceToCentre };
};

/**
 * Groups changes at stations by station, keeping their order.
 *
 * @param changes - The changes, each a line at a station.
 * @returns Station id to its changes.
 */
export const byStation = <Change extends { station: StationId; line: LineId }>(changes: Change[]): Map<StationId, Change[]> => {
  const grouped = new Map<StationId, Change[]>();
  for (const change of changes) pushTo(grouped, change.station, change);
  return grouped;
};

/**
 * Since when a stretch coming back after a spell suspended was closed: the earliest its line segments'
 * periods before them closed.
 *
 * @param lineSegments - The stretch's line segments, each the period after one that closed.
 * @returns The timestamp.
 */
export const suspendedSince = (lineSegments: LineSegment[]): number =>
  Math.min(...lineSegments.map(lineSegment => required(lineSegment.previous?.closes ?? undefined, 'the closing of a period a line came back after')));

/**
 * When a stretch suspended for a spell is all back: the latest its line segments' periods after them open.
 *
 * @param lineSegments - The stretch's line segments, each with a period after it.
 * @returns The timestamp.
 */
export const suspendedUntil = (lineSegments: LineSegment[]): number =>
  Math.max(...lineSegments.map(lineSegment => required(lineSegment.next ?? undefined, 'the period a suspended line comes back for').opens));

/**
 * Marks the spells that are brief: those whose return is the very next step, nothing else happening
 * while they last, so a spell and its return play as one moment. A stretch's spell may close in parts
 * on different days, one line's suspensions in a row: brief if the next step brings back all of them
 * and no more. A station's is brief if the next step reopens it on the same lines.
 *
 * @param steps - The dated steps, in order: each brief spell's suspensions and return replaced, marked.
 */
export const markBriefSpells = (steps: Step[]): void => {
  const brief = new Set<number>();
  for (const [start, step] of steps.entries()) {
    let spell: number[] = [];
    if (step.kind === 'suspend') spell = stretchSpellFrom(steps, start);
    else if (step.kind === 'stationSuspend') spell = stationSpellFrom(steps, start);
    for (const index of spell) brief.add(index);
  }
  for (const index of brief) {
    const step = steps[index];
    if (step && 'brief' in step) steps[index] = { ...step, brief: true };
  }
};

/**
 * A stretch's brief spell from a suspension: the line's suspensions in a row from it, and the next
 * step, if that brings all of them back and no more.
 *
 * @param steps - The dated steps, in order.
 * @param start - The suspension's index.
 * @returns The spell's steps' indices; none if it is not brief from here.
 */
const stretchSpellFrom = (steps: readonly Step[], start: number): number[] => {
  const first = steps[start];
  if (first?.kind !== 'suspend') return [];
  const run: LineSegment[][] = [];
  for (const step of steps.slice(start)) {
    if (step.kind !== 'suspend' || step.line !== first.line) break;
    run.push(step.lineSegments);
  }
  const returning = run.flat().flatMap(lineSegment => (lineSegment.next ? [lineSegment.next] : []));
  const back = steps[start + run.length];
  const brief = back?.kind === 'resume' && back.line === first.line && sameMembers(back.lineSegments, returning);
  return brief ? Array.from({ length: run.length + 1 }, (_, offset) => start + offset) : [];
};

/**
 * A station's brief spell from its suspension: it and the next step, if that reopens it on the same lines.
 *
 * @param steps - The dated steps, in order.
 * @param start - The suspension's index.
 * @returns The spell's steps' indices; none if it is not brief.
 */
const stationSpellFrom = (steps: readonly Step[], start: number): number[] => {
  const [first, next] = [steps[start], steps[start + 1]];
  if (first?.kind !== 'stationSuspend' || next?.kind !== 'stationResume') return [];
  return next.station === first.station && sameMembers(next.lines, first.lines) ? [start, start + 1] : [];
};

/**
 * Whether two lists hold the same members, whatever their order.
 *
 * @param first - One list.
 * @param second - The other.
 * @returns Whether they match.
 */
const sameMembers = <Item>(first: readonly Item[], second: readonly Item[]): boolean => {
  const members = new Set(first);
  return members.size === new Set(second).size && second.every(item => members.has(item));
};

/**
 * Splits a stretch opening at once where it forks, so each part grows as one front a camera can
 * follow: the longest way from where it starts, then each branch leaving that way at one station,
 * grown from there (split again where it forks), two leaving at the same station apart. Track joining
 * that way at two stations, a loop, grows with it, side by side.
 *
 * @param stretch - A connected stretch's line segments.
 * @param stationsOnMap - Stations on the map before it opens.
 * @param coordOf - Where a station is.
 * @param centre - The network's centre.
 * @param stationsOnLine - Those of them on the stretch's own line: it grows out of its line first.
 * @returns Its parts, in the order they open.
 */
export const forkedParts = (
  stretch: LineSegment[],
  stationsOnMap: Set<StationId>,
  coordOf: (station: StationId) => LngLat,
  centre: LngLat,
  stationsOnLine: Set<StationId> = new Set(),
): LineSegment[][] => {
  const growth = planGrowth([...new Set(stretch.map(lineSegment => lineSegment.segment))], stationsOnMap, coordOf, centre, stationsOnLine);
  const kmAt = new Map(growth.reach.map(reached => [reached.station, reached.km]));
  // The longest way: back from the farthest station, each segment the one the front reached it by.
  const way = new Set<TrackSegment>();
  for (let station = growth.reach.at(-1)?.station; station !== undefined;) {
    const reachedBy = growth.plans.find(
      plan =>
        !way.has(plan.segment) &&
        (plan.fromStationA ? plan.segment.stationB : plan.segment.stationA) === station &&
        Math.abs(plan.startKm + plan.segment.lengthKm - (kmAt.get(station) ?? 0)) < 1e-6,
    );
    if (!reachedBy) break;
    way.add(reachedBy.segment);
    station = reachedBy.fromStationA ? reachedBy.segment.stationA : reachedBy.segment.stationB;
  }
  const first = stretch.filter(lineSegment => way.has(lineSegment.segment));
  const rest = stretch.filter(lineSegment => !way.has(lineSegment.segment));
  if (first.length === 0 || rest.length === 0) return [stretch];
  const onWay = new Set([...way].flatMap(segment => [segment.stationA, segment.stationB]));
  const branches: LineSegment[][] = [];
  for (const part of connectedStretches(rest, coordOf, centre, onWay)) {
    const forks = new Set(part.flatMap(({ segment }) => [segment.stationA, segment.stationB]).filter(station => onWay.has(station)));
    if (forks.size === 1) branches.push(part);
    else first.push(...part);
  }
  const firstStations = first.flatMap(({ segment }) => [segment.stationA, segment.stationB]);
  const drawn = new Set([...stationsOnMap, ...firstStations]);
  const onLine = new Set([...stationsOnLine, ...firstStations]);
  return [first, ...branches.flatMap(branch => forkedParts(branch, drawn, coordOf, centre, onLine))];
};

/**
 * The unsettled station nearest the growth's start.
 *
 * @param distances - Distance found so far to each station.
 * @param settled - Stations whose distance is final.
 * @returns The station, or `null` when every reached station is settled.
 */
const nearestUnsettled = (distances: Map<StationId, number>, settled: Set<StationId>): StationId | null => {
  let nearest: StationId | null = null;
  let nearestKm = Infinity;
  for (const [station, km] of distances)
    if (!settled.has(station) && km < nearestKm) {
      nearest = station;
      nearestKm = km;
    }
  return nearest;
};

/**
 * How a stretch of new track grows: from one place, so its front moves one way and a camera can follow
 * it. It starts at an end of the stretch already on its own line (an extension grows out of the line it
 * extends, though its far end meets another line), else one on the map (it grows out of the network),
 * else at its end nearest the centre (a line between two stations, or crossing the network, grows from
 * one end through them); only a loop, which has no end, starts at a station on its own line, else one
 * on the map, else the one nearest the centre. Each segment starts drawing when the front reaches its nearer end, so a stretch
 * that forks grows its branches side by side (a timeline opens them one by one: `forkedParts`) and stations are reached in order of distance.
 *
 * @param segments - The stretch's segments.
 * @param stationsOnMap - Stations on the map before the stretch opens.
 * @param coordOf - Where a station is.
 * @param centre - What a choice between two starts favours: the one nearer it.
 * @param stationsOnLine - Those of the stations on the map on the stretch's own line.
 * @returns The growth plan.
 */
export const planGrowth = (
  segments: TrackSegment[],
  stationsOnMap: Set<StationId>,
  coordOf: (station: StationId) => LngLat,
  centre: LngLat,
  stationsOnLine: Set<StationId> = new Set(),
): Growth => {
  const segmentsAt = new Map<StationId, TrackSegment[]>();
  for (const segment of segments) for (const station of [segment.stationA, segment.stationB]) pushTo(segmentsAt, station, segment);
  const stations = [...segmentsAt.keys()];
  const nearCentre = (first: StationId, second: StationId) => distanceKm(coordOf(first), centre) - distanceKm(coordOf(second), centre);
  const ends = stations.filter(station => segmentsAt.get(station)?.length === 1);
  const onLine = (candidates: StationId[]) => candidates.filter(station => stationsOnLine.has(station));
  const onMap = (candidates: StationId[]) => candidates.filter(station => stationsOnMap.has(station));
  const [source] =
    [onLine(ends), onMap(ends), ends, onLine(stations), onMap(stations), stations]
      .map(candidates => candidates.toSorted(nearCentre))
      .find(candidates => candidates.length > 0) ?? [];
  const sources = source === undefined ? [] : [source];

  // Dijkstra over the stretch: the graphs are small, so a linear scan for the next station is fine.
  const distances = new Map(sources.map(station => [station, 0]));
  const settled = new Set<StationId>();
  for (let current = nearestUnsettled(distances, settled); current !== null; current = nearestUnsettled(distances, settled)) {
    settled.add(current);
    const currentKm = required(distances.get(current), `how far ${current} is`);
    for (const segment of segmentsAt.get(current) ?? []) {
      const other = segment.stationA === current ? segment.stationB : segment.stationA;
      if (currentKm + segment.lengthKm < (distances.get(other) ?? Infinity)) distances.set(other, currentKm + segment.lengthKm);
    }
  }

  const plans = segments.map(segment => {
    const kmToA = distances.get(segment.stationA) ?? 0;
    const kmToB = distances.get(segment.stationB) ?? 0;
    return { segment, fromStationA: kmToA <= kmToB, startKm: Math.min(kmToA, kmToB) };
  });
  return {
    plans,
    totalKm: Math.max(0.01, ...plans.map(plan => plan.startKm + plan.segment.lengthKm)),
    reach: [...distances].map(([station, km]) => ({ station, km, isNew: !stationsOnMap.has(station) })).toSorted((first, second) => first.km - second.km),
  };
};
