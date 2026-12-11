import type { LngLat } from '@raillineage/core/geometry.types';
import { required } from '@raillineage/core/required.utils';
import type { LineSegment } from '@raillineage/network/engine.types';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { FeatureCollection, LineFeature, NetworkSnapshot, PointFeature, StationLines, StationsFound } from './snapshot.types';
import type { RenderState, ResolvedLine, SideBySide } from './style.types';
import { offsetFor, resolveLine } from './style.utils';

/**
 * Which lines run side by side on each segment: those open, plus those the step playing has make
 * room, so the track already on the map moves aside before the new line draws in.
 *
 * @param state - The frame's render state.
 * @param lineSegments - The line segments.
 * @param resolved - Each line as drawn.
 * @returns The lines on each segment, in side-by-side order.
 */
const buildSideBySide = (state: RenderState, lineSegments: LineSegment[], resolved: Map<LineId, ResolvedLine>): SideBySide => {
  const sideBySide: SideBySide = new Map();
  for (const lineSegment of lineSegments) {
    const onMap = state.timeline.isOpen(lineSegment, state.cursor) || state.base.makesRoom.has(lineSegment);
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
 * Whether a line is back on a segment it was suspended from: its period after this one open, or over too.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @returns Whether it has returned.
 */
const hasReturned = ({ timeline, cursor }: RenderState, lineSegment: LineSegment): boolean =>
  lineSegment.next !== null && (timeline.isOpen(lineSegment.next, cursor) || timeline.hasClosed(lineSegment.next, cursor));

/**
 * Whether a line is suspended from a segment for a spell now: this period over, the next not yet open.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @returns Whether its spell lasts.
 */
const inLineSpell = (state: RenderState, lineSegment: LineSegment): boolean =>
  lineSegment.next !== null && state.timeline.hasClosed(lineSegment, state.cursor) && !hasReturned(state, lineSegment);

/**
 * Whether a line's track shows as a ghost: track a line is leaving is one as it goes; suspended, until
 * its line returns there. Closed for good, it is gone.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @param leaving - The step playing has taken it from the network.
 * @returns Whether it is drawn as a ghost.
 */
const leavesGhost = (state: RenderState, lineSegment: LineSegment, leaving: boolean): boolean =>
  (leaving && !hasReturned(state, lineSegment)) || inLineSpell(state, lineSegment);

/**
 * Adds the stations of a line's track suspended for a spell that it will call at again when back.
 *
 * @param state - The frame's render state.
 * @param lineSegment - The line's track on a segment.
 * @param line - The line as drawn.
 * @param resting - The stations so far.
 */
const addSpellStations = (state: RenderState, lineSegment: LineSegment, line: ResolvedLine, resting: Map<StationId, StationLines>): void => {
  if (!inLineSpell(state, lineSegment)) return;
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
      if (state.timeline.inStationSpell(station, lineSegment.line, state.cursor)) addResting(found.resting, station, line);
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
 * Everything already on the map at the cursor, as the step playing has it: lines, planned and closed
 * track, stations and their lines.
 *
 * @param state - The frame's render state.
 * @returns The snapshot.
 */
export const buildNetworkSnapshot = (state: RenderState): NetworkSnapshot => {
  const { timeline, cursor, index, base } = state;
  const resolved = new Map(index.lineIds.map(line => [line, resolveLine(state, line)]));
  const sideBySide = buildSideBySide(state, index.lineSegments, resolved);

  const lines: LineFeature[] = [];
  const planned: LineFeature[] = [];
  const ghosts: LineFeature[] = [];
  // The lines drawn on each segment: a line drawn as another is drawn once.
  const drawn = new Map<number, Set<LineId>>();
  const found: StationsFound = { stations: new Map(), staying: new Set(), built: new Set(), resting: new Map() };
  const { stations } = found;

  for (const lineSegment of index.lineSegments) {
    const { segment } = lineSegment;
    const leaving = base.leavesOut.has(lineSegment);
    const line = required(resolved.get(lineSegment.line), 'a line as drawn');
    if (leavesGhost(state, lineSegment, leaving)) ghosts.push(lineFeature(segment.coordinates, state.baseColor(lineSegment.line), 0, 0, line.id));
    addSpellStations(state, lineSegment, line, found.resting);
    if (!timeline.isOpen(lineSegment, cursor)) continue;
    const isPlanned = lineSegment.section !== null;
    const drawnHere = drawn.get(segment.index) ?? new Set<LineId>();
    if (!leaving && !drawnHere.has(line.id)) {
      drawnHere.add(line.id);
      drawn.set(segment.index, drawnHere);
      (isPlanned ? planned : lines).push(lineFeature(segment.coordinates, line.color, offsetFor(sideBySide, segment, line.id), 0, line.id, isPlanned));
    }
    addServedStations(state, lineSegment, line, leaving, found);
  }

  const { transfers, linked } = linkTransfers(state, stations);

  return {
    sideBySide,
    lines: { type: 'FeatureCollection', features: lines },
    planned: { type: 'FeatureCollection', features: planned },
    ghosts: { type: 'FeatureCollection', features: ghosts },
    transfers: { type: 'FeatureCollection', features: transfers },
    linked,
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
