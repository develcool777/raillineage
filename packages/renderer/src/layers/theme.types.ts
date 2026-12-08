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
  /** A station's names in other languages, in italic under its name: a shade softer than it. */
  localLabel: string;
  labelHalo: string;
  /** Opacity of the blurred glow under every line. */
  glowOpacity: number;
  /** Interchange dot outline. */
  interchangeRing: string;
  /** Minimap viewport box. */
  viewport: string;
  /** A train's body, over its line's colour, and the shadow under it. */
  trainBody: string;
  trainShadow: string;
};
