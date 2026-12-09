import type { StyleImageMetadata } from 'maplibre-gl';

/** An image for the map, as MapLibre's `addImage` takes it: its pixels, and how it is laid out. */
export type TagImage = {
  image: { width: number; height: number; data: Uint8Array };
  options: Partial<StyleImageMetadata>;
};
