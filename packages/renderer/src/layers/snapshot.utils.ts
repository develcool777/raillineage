import type { LineIdentity, Scene, SceneTrack, TrackState } from '@raillineage/engine/scene.types';
import type { LineId, StationId } from '@raillineage/parser/network.types';
import type { LngLat } from '@raillineage/utils/geometry.types';
import { required } from '@raillineage/utils/required.utils';
import type { MapText } from '../transitMap.types';
import { interchangePauseFeatures, pillFeatures } from './pauses.utils';
import type { FeatureCollection, LineFeature, NetworkSnapshot, PointFeature, StationLines } from './snapshot.types';
import type { LineColors, RenderState } from './style.types';
import { colorsAsDrawn, offsetFor } from './style.utils';

/**
 * A line's track on a segment as a feature: in its line's colour, in its place side by side, dashed a
 * plan's; track gone grey, alone on its segment.
 *
 * @param state - The frame's render state.
 * @param scene - The scene it is in.
 * @param colorOf - Each line's colour this frame.
 * @param track - The track.
 * @returns The feature.
 */
const trackFeature = (state: RenderState, scene: Scene, colorOf: LineColors, track: SceneTrack): LineFeature => {
  const { line } = track;
  const segment = required(state.index.segments[track.segment], `segment ${track.segment}`);
  if (track.state === 'gone') return lineFeature(segment.coordinates, '', 0, 0, line.id);
  return lineFeature(segment.coordinates, colorOf(line), offsetFor(scene.sideBySide, segment, line.id), 0, line.id, track.state === 'planned');
};

/**
 * Lines at a station, each in its colour this frame.
 *
 * @param colorOf - Each line's colour this frame.
 * @param lines - The lines, as drawn.
 * @returns Each line's colour, by its id.
 */
const stationLinesOf = (colorOf: LineColors, lines: readonly LineIdentity[]): StationLines => new Map(lines.map(line => [line.id, colorOf(line)]));

/**
 * A scene's stations as the layers take them: those served, with their lines' colours, and those of
 * them only a plan reaches or the change playing takes with it; those out of service, with their lines
 * away; and those of either that are interchanges.
 *
 * @param scene - The scene.
 * @param colorOf - Each line's colour this frame.
 * @returns The stations.
 */
const stationsOf = (
  scene: Scene,
  colorOf: LineColors,
): Pick<NetworkSnapshot, 'stations' | 'plannedStations' | 'closingOnly' | 'interchanges' | 'outOfService'> => {
  const stations = new Map<StationId, StationLines>();
  const outOfService = new Map<StationId, StationLines>();
  const plannedStations = new Set<StationId>();
  const closingOnly = new Set<StationId>();
  const interchanges = new Set<StationId>();
  for (const [station, { lines, away, planned, closing, interchange }] of scene.stations) {
    if (lines.length > 0) stations.set(station, stationLinesOf(colorOf, lines));
    else outOfService.set(station, stationLinesOf(colorOf, away));
    if (planned) plannedStations.add(station);
    if (closing) closingOnly.add(station);
    if (interchange) interchanges.add(station);
  }
  return { stations, plannedStations, closingOnly, interchanges, outOfService };
};

/**
 * Everything already on the map at the cursor as features, as the step playing has it (the engine's
 * scene): lines, planned track, track gone for good and its stations, track closed for a spell with
 * its marks, stations and their lines, and a pause badge beside each station some of whose lines are
 * away while the rest call; in the theme's colours, and what is written of them as the app's text says it.
 *
 * @param state - The frame's render state: the network's geometry, the theme, how far lines have blended.
 * @param scene - What is on the map, in facts.
 * @param text - The app's words: a station's status, track closed for a spell.
 * @returns The snapshot.
 */
export const buildNetworkSnapshot = (state: RenderState, scene: Scene, text: MapText): NetworkSnapshot => {
  const { index } = state;
  const colorOf = colorsAsDrawn(state);
  const track: Record<TrackState, LineFeature[]> = { open: [], planned: [], paused: [], gone: [] };
  for (const each of scene.track) track[each.state].push(trackFeature(state, scene, colorOf, each));
  const stationLines = stationsOf(scene, colorOf);
  return {
    sideBySide: scene.sideBySide,
    lines: { type: 'FeatureCollection', features: track.open },
    planned: { type: 'FeatureCollection', features: track.planned },
    gone: { type: 'FeatureCollection', features: track.gone },
    goneStations: {
      type: 'FeatureCollection',
      features: scene.gone.map(({ station, line }) => pointFeature(index.coordOf(station), { id: station, line: line.id })),
    },
    // A station closed with its stretch says nothing of it: the stretch's pill says it, once.
    statuses: new Map(
      [...scene.statuses]
        .filter(([, status]) => status.kind !== 'closed')
        .map(([station, status]) => [station, text.status(status, line => index.lineOf(line).name)]),
    ),
    paused: { type: 'FeatureCollection', features: track.paused },
    interchangePauses: { type: 'FeatureCollection', features: interchangePauseFeatures(scene.badges, colorOf) },
    pills: { type: 'FeatureCollection', features: pillFeatures(scene.closures, colorOf, text.closed) },
    transfers: { type: 'FeatureCollection', features: scene.transfers.map(([from, to]) => lineFeature([index.coordOf(from), index.coordOf(to)], '', 0)) },
    linked: new Set(scene.transfers.flat()),
    ...stationLines,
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
