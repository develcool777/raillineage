import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { NetworkSketch, Theme } from '@raillineage/engine/facts.types';
import type { PictureSize } from '@raillineage/parser/files.types';
import type { Network } from '@raillineage/parser/network.types';
import type { StillRequest, StillTrack } from '@raillineage/renderer/basemapStill.types';
import { MAX_PREVIEW_ZOOM, PREVIEW_PADDING } from './preview.constants.ts';

/**
 * What a preview draws of a network's sketch: each line in the theme's colour, the network's first line
 * on top, dashed for a network never built.
 *
 * @param sketch - The network's sketch (`NetworkFacts.sketch`).
 * @param theme - The preview's theme.
 * @returns The track by line, bottom first.
 */
const trackOf = (sketch: NetworkSketch, theme: Theme): StillTrack[] =>
  sketch.lines.map(line => ({ color: line.color[theme], paths: line.paths, dashed: line.dashed }));

/**
 * The picture to take of a network: its sketch, framed by the box round the track it draws (the
 * sketch's `extent`), to fill the preview.
 *
 * @param network - The city's network.
 * @param theme - The preview's theme.
 * @param size - The preview's size, in CSS pixels.
 * @returns The request, or `null` for a network with no track to show.
 */
export const previewRequestOf = (network: Network, theme: Theme, size: PictureSize): StillRequest | null => {
  const sketch = NetworkFacts.create(network).sketch();
  if (!sketch.extent) return null;
  return { bounds: sketch.extent, padding: PREVIEW_PADDING, maxZoom: MAX_PREVIEW_ZOOM, ...size, track: trackOf(sketch, theme) };
};
