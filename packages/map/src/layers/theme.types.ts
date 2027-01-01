import type { StationChange } from '@raillineage/engine/facts.types';
import type { MapProps } from '../transitMap.types';

/** The colours of one theme, for the basemap and the overlay. */
export type Palette = {
  background: string;
  water: string;
  green: string;
  landuse: string;
  building: string;
  /** Buildings standing in 3D: a shade off the ground, so they read as built, lit by `buildingLight`. */
  standingBuilding: string;
  /** The light on buildings standing in 3D, and how strong: walls facing it lighter, the rest in shade. */
  buildingLight: string;
  buildingLightIntensity: number;
  road: string;
  majorRoad: string;
  rail: string;
  boundary: string;
  /** Basemap labels. */
  basemapText: string;
  basemapHalo: string;
  /** Station labels. */
  label: string;
  /** A station's other names, in italic under the one leading: a shade softer than it. */
  otherNamesLabel: string;
  labelHalo: string;
  /** What a station's card says it does, in a colour for each kind: back, closing, for a spell, renamed. */
  changes: Record<StationChange['kind'], string>;
  /** Opacity of the blurred glow under every line. */
  glowOpacity: number;
  /** Track and stations gone for good: grey, the one colour no line wears, so a line's own means trains run. */
  gone: string;
  /** Interchange dot outline. */
  interchangeRing: string;
  /** Minimap viewport box. */
  viewport: string;
  /** A train's body, over its line's colour, and the shadow under it. */
  trainBody: string;
  trainShadow: string;
};

/** How the basemap is shown, as a map's props set it: naming its streets and places or not, all of the city or its land and water alone. */
export type BasemapShown = Pick<MapProps, 'streetLabels' | 'basemap'>;
