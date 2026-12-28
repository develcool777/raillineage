import { closedForGood, closesForGood, closesForSpell, inLineSpell, spellStretches } from '@raillineage/engine/engine.spells';
import { stationStatusAt } from '@raillineage/engine/engine.stations';
import type { LineSegment } from '@raillineage/engine/engine.types';
import type { AwayLine, StationStatus } from '@raillineage/engine/facts.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import type { MapText } from '../transitMap.types';
import { interchangePauseFeatures, pillFeatures } from './pauses.utils';
import type { FeatureCollection, GoneStationProperties, LineFeature, NetworkSnapshot, PointFeature, StationLines, StationsFound } from './snapshot.types';
import type { RenderState, ResolvedLine, SideBySide } from './style.types';
import { offsetFor, resolveLine } from './style.utils';

/**
 * Which lines run side by side on each segment: those open, those away for a spell, whose track keeps
 * its place, and those the step playing has make room, so the track already on the map moves aside
 * before the new line draws in.
 *
 * @param state - The frame's render state.
 * @param lineSegments - The line segments.
 * @param resolved - Each line as drawn.
 * @returns The lines on each segment, in side-by-side order.
 */
const buildSideBySide = (state: RenderState, lineSegments: LineSegment[], resolved: Map<LineId, ResolvedLine>): SideBySide => {
  const sideBySide: SideBySide = new Map();
  for (const lineSegment of lineSegments) {
    const onMap =
      state.timeline.isOpen(lineSegment, state.cursor) || inLineSpell(state.timeline, lineSegment, state.cursor) || state.base.makesRoom.has(lineSegment);
    if (!onMap) continue;
    const lineId = required(resolved.get(lineSegment.line), 'a line as drawn').id;
    const onSegment = sideBySide.get(lineSegment.segment.index) ?? [];
    if (!onSegment.includes(lineId)) onSegment.push(lineId);
    sideBySide.set(lineSegment.segment.index, onSegment);
  }
  return new Map([...sideBySide].map(([segment, lines]) => [segment, lines.toSorted(state.index.compareLines)]));
};

/**
 * The transfers with both stations on the map: a link between their dots, and the stations so linked.
 *
 * @param state - The frame's render state.
 * @param stations - The stations on the map.
 * @returns The links, and the stations at either end.
 */
const linkTransfers = (state: RenderState, stations: Map<StationId, StationLines>): { transfers: LineFeature[]; linked: Set<StationId> } => {
  const transfers: LineFeature[] = [];
  const linked = new Set<StationId>();
  for (const { stationA, stationB } of state.index.network.transfers ?? []) {
    if (!stations.has(stationA) || !stations.has(stationB)) continue;
    transfers.push(lineFeature([state.index.coordOf(stationA), state.index.coordOf(stationB)], '', 0));
    linked.add(stationA).add(stationB);
  }
  return { transfers, linked };
};

/**
 * Whether a line's track is away for a spell: suspended, until its line returns there, or as the
 * step playing takes it for one.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @param leaving - The step playing has taken it from the network.
 * @returns Whether it is drawn paused.
 */
const isPaused = (state: RenderState, lineSegment: LineSegment, leaving: boolean): boolean =>
  (leaving && closesForSpell(lineSegment)) || inLineSpell(state.timeline, lineSegment, state.cursor);

/**
 * Whether a line has left its track for good: closed, or as the step playing takes it for good.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @param leaving - The step playing has taken it from the network.
 * @returns Whether it is drawn gone.
 */
const isGone = (state: RenderState, lineSegment: LineSegment, leaving: boolean): boolean =>
  (leaving && closesForGood(state.index, lineSegment)) || closedForGood(state.index, state.timeline, lineSegment, state.cursor);

/**
 * Track gone for good where no line is drawn, open or paused, once a segment, and the stations on it
 * that a line of it called at and none calls at now, or that the step playing takes off the map.
 *
 * @param state - The frame's render state.
 * @param resolved - Each line as drawn.
 * @param drawn - Whether a line is drawn on a segment.
 * @param found - The stations on the map, and those staying.
 * @returns The track and its stations.
 */
const goneFeatures = (
  state: RenderState,
  resolved: Map<LineId, ResolvedLine>,
  drawn: (segment: number) => boolean,
  found: StationsFound,
): { track: LineFeature[]; stations: PointFeature<GoneStationProperties>[] } => {
  const track: LineFeature[] = [];
  const done = new Set<number>();
  const stations = new Map<StationId, PointFeature<GoneStationProperties>>();
  for (const lineSegment of state.index.lineSegments) {
    const { segment } = lineSegment;
    if (done.has(segment.index) || drawn(segment.index) || !isGone(state, lineSegment, state.base.leavesOut.has(lineSegment))) continue;
    done.add(segment.index);
    const line = required(resolved.get(lineSegment.line), 'a line as drawn').id;
    track.push(lineFeature(segment.coordinates, '', 0, 0, line));
    for (const station of [segment.stationA, segment.stationB]) {
      const left = state.timeline.everServes(station, lineSegment.line) && !found.staying.has(station) && !found.resting.has(station);
      if (left && !stations.has(station)) stations.set(station, pointFeature(state.index.coordOf(station), { id: station, line }));
    }
  }
  return { track, stations: [...stations.values()] };
};

/**
 * What each station named on the map is, where it is not simply served: as the step playing leaves
 * the network once it takes track from it, as the track is drawn.
 *
 * @param state - The frame's render state.
 * @param stations - The stations: on the map, out of service, and gone.
 * @returns Each one's status; those simply served left out.
 */
const statusesOf = (state: RenderState, stations: Iterable<StationId>): Map<StationId, StationStatus> => {
  const statuses = new Map<StationId, StationStatus>();
  const cursor = state.base.leavesOut.size > 0 ? state.cursor + 1 : state.cursor;
  for (const station of stations) {
    const status = stationStatusAt(state.index, state.timeline, station, cursor);
    if (status) statuses.set(station, status);
  }
  return statuses;
};

/**
 * The stations some of whose lines are away for a spell while the rest call, and those lines.
 *
 * @param statuses - What each station is, where it is not simply served.
 * @returns Each such station's lines away.
 */
const partlyAway = (statuses: ReadonlyMap<StationId, StationStatus>): Map<StationId, readonly AwayLine[]> => {
  const partly = new Map<StationId, readonly AwayLine[]>();
  for (const [station, status] of statuses) if (status.kind === 'partly') partly.set(station, status.away);
  return partly;
};

/**
 * Adds a line's track to those drawn on a segment, unless a line drawn as the same is there already.
 *
 * @param drawn - The lines drawn on each segment so far.
 * @param lineSegment - The line's track on a segment.
 * @param line - The line as drawn.
 * @returns Whether it is added: the first of its line there.
 */
const firstDrawn = (drawn: Map<number, Set<LineId>>, lineSegment: LineSegment, line: ResolvedLine): boolean => {
  const drawnHere = drawn.get(lineSegment.segment.index) ?? new Set<LineId>();
  if (drawnHere.has(line.id)) return false;
  drawn.set(lineSegment.segment.index, drawnHere.add(line.id));
  return true;
};

/**
 * Adds the stations of a line's track suspended for a spell that it will call at again when back.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @param line - The line as drawn.
 * @param resting - The stations so far.
 */
const addSpellStations = (state: RenderState, lineSegment: LineSegment, line: ResolvedLine, resting: Map<StationId, StationLines>): void => {
  if (!inLineSpell(state.timeline, lineSegment, state.cursor)) return;
  const { segment } = lineSegment;
  for (const station of [segment.stationA, segment.stationB])
    if (state.timeline.servesStation(station, lineSegment.line, state.cursor)) addResting(resting, station, line);
};

/**
 * Adds a station a line will call at again after a spell, with the line's colour.
 *
 * @param resting - The stations so far.
 * @param station - The station.
 * @param line - The line as drawn.
 */
const addResting = (resting: Map<StationId, StationLines>, station: StationId, line: ResolvedLine): void => {
  resting.set(station, (resting.get(station) ?? new Map<LineId, string>()).set(line.id, line.color));
};

/**
 * Adds the stations an open line's track serves at its ends to those on the map, with the line's colour.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment, open at the cursor.
 * @param line - The line as drawn.
 * @param leaving - The step playing has taken it from the network: its stations stay only by another line.
 * @param found - The stations so far, and those staying and built.
 */
const addServedStations = (state: RenderState, lineSegment: LineSegment, line: ResolvedLine, leaving: boolean, found: StationsFound): void => {
  const { segment } = lineSegment;
  for (const station of [segment.stationA, segment.stationB]) {
    if (!state.timeline.servesStation(station, lineSegment.line, state.cursor)) {
      // Skipped for a spell, the line running on through: back once it is over.
      if (state.timeline.stationSpellAt(station, lineSegment.line, state.cursor)) addResting(found.resting, station, line);
      continue;
    }
    const served = found.stations.get(station) ?? new Map<LineId, string>();
    served.set(line.id, line.color);
    found.stations.set(station, served);
    if (!leaving) found.staying.add(station);
    if (lineSegment.section === null) found.built.add(station);
  }
};

/**
 * Everything already on the map at the cursor, as the step playing has it: lines, planned track, track
 * gone for good and its stations, track closed for a spell with its marks, stations and their lines,
 * and a pause badge beside each station some of whose lines are away while the rest call; what is
 * written of them as the app's text says it.
 *
 * @param state - The frame's render state.
 * @param text - The app's words: a station's status, track closed for a spell.
 * @returns The snapshot.
 */
export const buildNetworkSnapshot = (state: RenderState, text: MapText): NetworkSnapshot => {
  const { timeline, cursor, index, base } = state;
  const resolved = new Map(index.lineIds.map(line => [line, resolveLine(state, line)]));
  const sideBySide = buildSideBySide(state, index.lineSegments, resolved);

  const lines: LineFeature[] = [];
  const planned: LineFeature[] = [];
  const paused: LineFeature[] = [];
  const away: LineSegment[] = [];
  // The lines drawn on each segment, open and paused: a line drawn as another is drawn once.
  const drawn = new Map<number, Set<LineId>>();
  const drawnPaused = new Map<number, Set<LineId>>();
  const found: StationsFound = { stations: new Map(), staying: new Set(), built: new Set(), resting: new Map() };
  const { stations } = found;

  for (const lineSegment of index.lineSegments) {
    const { segment } = lineSegment;
    const leaving = base.leavesOut.has(lineSegment);
    const line = required(resolved.get(lineSegment.line), 'a line as drawn');
    if (isPaused(state, lineSegment, leaving)) {
      away.push(lineSegment);
      if (firstDrawn(drawnPaused, lineSegment, line))
        paused.push(lineFeature(segment.coordinates, line.color, offsetFor(sideBySide, segment, line.id), 0, line.id));
    }
    addSpellStations(state, lineSegment, line, found.resting);
    if (!timeline.isOpen(lineSegment, cursor)) continue;
    const isPlanned = lineSegment.section !== null;
    if (!leaving && firstDrawn(drawn, lineSegment, line))
      (isPlanned ? planned : lines).push(lineFeature(segment.coordinates, line.color, offsetFor(sideBySide, segment, line.id), 0, line.id, isPlanned));
    addServedStations(state, lineSegment, line, leaving, found);
  }

  const { transfers, linked } = linkTransfers(state, stations);
  const gone = goneFeatures(state, resolved, segment => drawn.has(segment) || drawnPaused.has(segment), found);
  const statuses = statusesOf(state, new Set([...stations.keys(), ...found.resting.keys(), ...gone.stations.map(feature => feature.properties.id)]));
  const partly = partlyAway(statuses);
  const interchangePauses = interchangePauseFeatures(partly, station => index.lineSegmentsAt(station), resolved, new Set(away), base.pausing);

  return {
    sideBySide,
    lines: { type: 'FeatureCollection', features: lines },
    planned: { type: 'FeatureCollection', features: planned },
    gone: { type: 'FeatureCollection', features: gone.track },
    goneStations: { type: 'FeatureCollection', features: gone.stations },
    // A station closed with its stretch says nothing of it: the stretch's pill says it, once.
    statuses: new Map(
      [...statuses]
        .filter(([, status]) => status.kind !== 'closed')
        .map(([station, status]) => [station, text.status(status, line => index.lineOf(line).name)]),
    ),
    paused: { type: 'FeatureCollection', features: paused },
    interchangePauses: { type: 'FeatureCollection', features: interchangePauses },
    pills: { type: 'FeatureCollection', features: pillFeatures(spellStretches(index, timeline, away, cursor), resolved, base.pausing, text.closed) },
    transfers: { type: 'FeatureCollection', features: transfers },
    linked,
    partlyServed: new Set(partly.keys()),
    stations,
    plannedStations: new Set([...stations.keys()].filter(station => !found.built.has(station))),
    closingOnly: new Set([...stations.keys()].filter(station => !found.staying.has(station))),
    outOfService: new Map([...found.resting].filter(([station]) => !stations.has(station))),
  };
};

/**
 * A collection with no features.
 *
 * @returns An empty feature collection.
 */
export const emptyCollection = <Item>(): FeatureCollection<Item> => ({ type: 'FeatureCollection', features: [] });

/**
 * A line feature.
 *
 * @param coordinates - Its points, in the direction it is drawn.
 * @param color - Its colour.
 * @param offset - Its side-by-side slot, relative to the direction of `coordinates`.
 * @param highlight - 0 normally, up to 1 for new track.
 * @param line - The line as drawn (`resolveLine`), what `focusedLines` is matched against; none for a transfer's link.
 * @param planned - A plan's track, not built: drawn dashed.
 * @returns The feature.
 */
export const lineFeature = (coordinates: LngLat[], color: string, offset: number, highlight = 0, line: LineId | '' = '', planned = false): LineFeature => ({
  type: 'Feature',
  properties: { color, offset, highlight, line, planned },
  geometry: { type: 'LineString', coordinates },
});

/**
 * A point feature.
 *
 * @param coordinates - Where it is.
 * @param properties - Its properties.
 * @returns The feature.
 */
export const pointFeature = <Properties>(coordinates: LngLat, properties: Properties): PointFeature<Properties> => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Point', coordinates },
});
