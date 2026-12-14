import type { LngLat } from '@raillineage/core/geometry.types';
import type { StationChange } from '@raillineage/network/engine.types';
import type { LineId, StationId } from '@raillineage/schema/network.types';
import type { RouteStopKind } from '../overlay/overlay.types';
import type { SideBySide } from './style.types';

/** Everything already on the map at a cursor. Rebuilt only when the cursor, the theme or what the step playing asks of it change. */
export type NetworkSnapshot = {
  sideBySide: SideBySide;
  lines: FeatureCollection<LineFeature>;
  /** A plan's track, drawn dashed in its line's colour. */
  planned: FeatureCollection<LineFeature>;
  /**
   * Track closed for good, or closing for good as the step playing takes it, where no line is drawn:
   * thin and grey, under every line.
   */
  gone: FeatureCollection<LineFeature>;
  /** The stations on that track no line calls at any more, or that the step playing takes off the map: grey dots. */
  goneStations: FeatureCollection<PointFeature<GoneStationProperties>>;
  /**
   * What the stations on the map, those out of service and those gone are, where they are not simply
   * served, as written under their names (`stationStatusSaid`): "closed until August 2006", "closed 1973".
   */
  statuses: Map<StationId, string>;
  /** Track closed for a spell, or closing for one as the step playing takes it: its line's colour, faded, where it stands. */
  paused: FeatureCollection<LineFeature>;
  /** Each stretch closed for a spell, as lines along it for its pause badges. */
  pauses: FeatureCollection<PauseFeature>;
  /** Each line away for a spell from a station the rest of whose lines call: a pause badge beside it, on its track's side. */
  interchangePauses: FeatureCollection<PointFeature<InterchangePauseProperties>>;
  /** Where each stretch closed for a spell says when it is back: between two stations at its middle. */
  pills: FeatureCollection<PointFeature<PauseProperties>>;
  /** Stations on the map and the lines serving them. */
  stations: Map<StationId, StationLines>;
  /** Transfers with both stations on the map: a link between their dots. */
  transfers: FeatureCollection<LineFeature>;
  /** Stations on the map with a transfer to another on the map: drawn as interchanges. */
  linked: Set<StationId>;
  /** Stations on the map some of whose lines are away for a spell while the rest call: drawn as interchanges still. */
  partlyServed: Set<StationId>;
  /** Stations on the map that only a plan's track reaches: drawn as rings. */
  plannedStations: Set<StationId>;
  /** Stations all of whose lines the step playing has taken from the network: they fade out with it. */
  closingOnly: Set<StationId>;
  /**
   * Stations no line calls at for now, closed for a spell, on their track or on their own, and the
   * lines that will call again: kept on the map out of service, hollow and their names dimmed.
   */
  outOfService: Map<StationId, StationLines>;
};

/** The stations on the map as a snapshot gathers them: each with its lines, and those staying and built. */
export type StationsFound = {
  /** Each station on the map and the lines serving it. */
  stations: Map<StationId, StationLines>;
  /** Stations a line serves that the step playing leaves in the network. */
  staying: Set<StationId>;
  /** Stations built track reaches, not only a plan's. */
  built: Set<StationId>;
  /** Stations a line will call at again after a spell, and those lines, whether or not another calls now. */
  resting: Map<StationId, StationLines>;
};

/** Minimal GeoJSON, so the renderer needs no `@types/geojson`. */
type Feature<Geometry, Properties> = { type: 'Feature'; properties: Properties; geometry: Geometry };

/** A GeoJSON feature collection. */
export type FeatureCollection<Item> = { type: 'FeatureCollection'; features: Item[] };

/** Properties of a drawn line. */
type LineProperties = {
  color: string;
  /** Side-by-side slot on shared track: …-1, -0.5, 0, 0.5, 1… (see `style.utils.ts`). */
  offset: number;
  /** 1 for new track while its step plays, fading to 0. Draws it wider. */
  highlight: number;
  /** The line as drawn at this moment (`resolveLine`), so some lines can be brought forward (`focusedLines`); empty for a transfer's link. */
  line: LineId | '';
  /** A plan's track, not built: drawn dashed, growing as it stands. */
  planned: boolean;
};

/** A drawn line. */
export type LineFeature = Feature<{ type: 'LineString'; coordinates: LngLat[] }, LineProperties>;

/** Properties of a station gone for good, its dot grey. */
export type GoneStationProperties = {
  id: StationId;
  /** One of the lines it was on, as drawn, so some lines can be brought forward (`focusedLines`). */
  line: LineId;
};

/** Properties of a spell's stretch, as its marks show it. */
export type PauseProperties = {
  /** Its line's colour, the badges'. */
  color: string;
  /** The bars' colour on its line's (`inkOn`). */
  ink: string;
  /** When it is back, on its pill: "until August 2006". */
  label: string;
  /** The line as drawn, so some lines can be brought forward (`focusedLines`). */
  line: LineId;
  /** The step playing starts or ends its spell: its marks show as the step says (`StepDrawing.marks`). */
  stepping: boolean;
};

/** Properties of a line's pause badge beside a station the rest of whose lines call: its line's, but for the pill's words. */
export type InterchangePauseProperties = Omit<PauseProperties, 'label'> & {
  /** Where it stands from the station's middle, in its own size (`icon-offset`): towards its line's track. */
  offset: [number, number];
};

/** A spell's stretch, as a line along it for its badges. */
export type PauseFeature = Feature<{ type: 'LineString'; coordinates: LngLat[] }, PauseProperties>;

/** A stretch of a route: ridden on a line, in its colour, or walked between two stations. */
export type RouteFeature = Feature<{ type: 'LineString'; coordinates: LngLat[] }, { color: string; walk: boolean }>;

/** A stretch of track a reach colours, in its band's colour. */
export type ReachTrackFeature = Feature<{ type: 'LineString'; coordinates: LngLat[] }, { color: string }>;

/** Properties of a station a reach gets to: its band's colour, its name and time, and whether it is the start. */
export type ReachStopProperties = {
  color: string;
  /** Its name, and its time but at the start. */
  label: string;
  /** Its names in other languages, one to a line, under the label; `''` for none. */
  local: string;
  minutes: number;
  origin: boolean;
};

/** A ring of a city's outline. */
export type OutlineFeature = Feature<{ type: 'LineString'; coordinates: LngLat[] }, Record<string, never>>;

/** Properties of a stop on a route: how it is marked, its line's colour, and its names (`local` as `StationProperties` has it). */
export type RouteStopProperties = { kind: RouteStopKind; color: string; name: string; local: string };

/** A drawn point. */
export type PointFeature<Properties> = Feature<{ type: 'Point'; coordinates: LngLat }, Properties>;

/**
 * Properties of a station dot: what it is and shows, sent to MapLibre when they change. How it looks
 * this frame, as it pops in or fades, is its `StationLook`, set as feature state.
 */
export type StationProperties = {
  id: StationId;
  name: string;
  /** Its names in other languages, one to a line, written under its name; `''` for none. */
  local: string;
  /** Served by more than one (effective) line, linked to another by a transfer, or some of its lines away for a spell while the rest call. */
  interchange: boolean;
  color: string;
  /** Opened in the step playing now: pulses, and is labelled at any zoom. */
  highlighted: boolean;
  /** What it does of its own in the step playing, as its card says it (`StationChange`); `''` for nothing. */
  change: string;
  /** Which kind of change that is, its card's colour; `''` for none. */
  changeKind: StationChange['kind'] | '';
  /** The name it had, renamed in the step playing, struck through: in its label under the new; `''` for none. */
  formerName: string;
  /** Closing in the step playing, or going out of service: labelled at any zoom as its dot fades or empties. */
  closing: boolean;
  /** Only planned track reaches it: drawn hollow. */
  planned: boolean;
  /** What it is, where it is not simply served, written under its names: "closed until August 2006"; `''` for nothing. */
  status: string;
};

/** Properties of a station gone for good's label: grey, under its dot. */
export type GoneLabelProperties = Pick<StationProperties, 'id' | 'name' | 'local' | 'status'>;

/** How a station dot looks this frame: its feature state, changed with no data sent. */
export type StationLook = {
  /** Pop-in scale, 0 → 1 (overshoots a little on the way). */
  scale: number;
  opacity: number;
  /** How far out of service for a spell, 0..1: its fill goes, and its names dim. */
  out: number;
  /**
   * How its name shows where it stays named once the step playing ends, close in: as its dot; one
   * closing, up while its dot goes, then going with its step.
   */
  labelOpacity: number;
  /**
   * How its name shows where only the step playing names it, zoomed out, and its card: fading as the
   * step ends; one not marked, as its label.
   */
  markOpacity: number;
};

/** Properties of a ring round a station: a new one's pulse, or a closing one's, closing in. */
export type PulseProperties = { id: string; color: string };

/** How a ring looks this frame: its feature state. */
export type PulseLook = { radius: number; opacity: number };

/** Properties of the glowing dot at a growing line's tip. */
export type HeadProperties = { color: string };

/** The lines serving a station: effective line id to colour. */
export type StationLines = Map<LineId, string>;
