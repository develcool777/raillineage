import { NetworkFacts } from '@raillineage/engine/facts.service';
import type { StillShown } from '@raillineage/map/basemapStill.types';
import type { City } from '@raillineage/parser/city.types';
import type { CityPicture } from '@raillineage/parser/files.types';
import { PICTURE_MAX_ZOOM, PICTURE_PADDING, PICTURE_THEMES } from '~/features/pictures/pictures.constants';

/**
 * What one of a city's pictures shows: its network at a glance (`NetworkFacts.sketch`: each line's track today, the
 * network's first line on top, or a network never built, its first plan's, dashed), in the picture's theme and its
 * colours, framed by the box round that track.
 *
 * @param city - The city, as the parser reads it.
 * @param picture - Which of its pictures.
 * @returns What its still shows, or `null` for a network with no track to frame.
 */
export const pictureOf = (city: City, picture: CityPicture): StillShown | null => {
  const sketch = NetworkFacts.create(city).sketch();
  if (!sketch.extent) return null;
  const theme = PICTURE_THEMES[picture];
  return {
    theme,
    bounds: sketch.extent,
    padding: PICTURE_PADDING,
    maxZoom: PICTURE_MAX_ZOOM,
    track: sketch.lines.map(line => ({ color: line.color[theme], paths: line.paths, dashed: line.dashed })),
  };
};
