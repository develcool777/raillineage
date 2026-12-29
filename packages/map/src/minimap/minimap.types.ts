import type { Bounds } from '@raillineage/utils/geometry.types';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { Palette } from '../layers/theme.types';
import type { CreateMap } from '../transitMap.types';

/** What a `Minimap` is made with. */
export type MinimapOptions = {
  /** Where it is drawn. */
  container: HTMLElement;
  /** The map whose view it outlines. */
  main: MapLibreMap;
  /** Makes its own map. */
  createMap: CreateMap;
  /** The basemap's style. */
  style: string;
  /** What it frames: the network's extent (`NetworkFacts.extent`); `null` for one with no track, nothing to frame. */
  extent: Bounds | null;
  /** The theme's colours. */
  palette: Palette;
};

/** A box on the screen, pixels from its container's top left. */
export type ScreenBox = { left: number; top: number; width: number; height: number };

/** A point on the screen, pixels from its container's top left. */
export type ScreenPoint = { x: number; y: number };
