import type { Bounds } from '@raillineage/utils/geometry.types';
import type { MapOptions } from 'maplibre-gl';
import type { CameraPose } from '../planning/camera.types';
import { OPENING_MAX_ZOOM, OPENING_SIDE_PADDING } from '../transitMap.constants';
import type { MapView, Padding } from '../transitMap.types';

/**
 * Where the map opens: a view the app linked to, or the whole network, fitted clear of the title, the
 * playback bar and the panels laid over the map; a network with no track, and no view, where the map
 * itself opens.
 *
 * @param view - The view linked to, if any.
 * @param extent - The network's extent (`NetworkFacts.extent`); `null` for one with no track.
 * @param padding - The room the app's panels take up.
 * @param cover - The panels laid over the map's edges.
 * @returns The map's opening camera.
 */
export const openingOf = (
  view: MapView | undefined,
  extent: Bounds | null,
  padding: Padding,
  cover: Padding,
): Pick<MapOptions, 'center' | 'zoom' | 'bounds' | 'fitBoundsOptions'> => {
  if (view) return { center: view.center, zoom: view.zoom };
  if (!extent) return {};
  return {
    bounds: extent,
    // Clear of the title and playback bar; the sides stay narrow, as their panels are small until playback.
    fitBoundsOptions: {
      padding: {
        top: padding.top + cover.top,
        bottom: padding.bottom + cover.bottom,
        left: OPENING_SIDE_PADDING + cover.left,
        right: OPENING_SIDE_PADDING + cover.right,
      },
      maxZoom: OPENING_MAX_ZOOM,
    },
  };
};

/**
 * Whether two poses are the one: the camera set at one is set at the other already.
 *
 * @param first - One pose.
 * @param second - The other.
 * @returns True if every number of them is the same.
 */
export const samePose = (first: CameraPose, second: CameraPose): boolean =>
  first.center[0] === second.center[0] &&
  first.center[1] === second.center[1] &&
  first.zoom === second.zoom &&
  first.bearing === second.bearing &&
  first.pitch === second.pitch;
