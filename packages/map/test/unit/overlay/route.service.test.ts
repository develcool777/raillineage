import { describe, expect, test } from 'vitest';
import { LAYERS, NAME_SIDES, SOURCES } from '../../../src/layers/ids.constants';
import type { RouteFeature } from '../../../src/layers/snapshot.types';
import { pointFeature } from '../../../src/layers/snapshot.utils';
import { PALETTES } from '../../../src/layers/theme.constants';
import { RouteLayer } from '../../../src/overlay/route.service';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { labelSections, mapColor, sectionLooks } from '../../support/label.utils';

describe('RouteLayer', () => {
  test('draws a route and its stops, coloured for the theme, and clears it', () => {
    const fake = fakeMap();
    const layer = new RouteLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.dark);
    expect(fake.layers.get(LAYERS.routeCasing)?.paint['line-color']).toBe(PALETTES.dark.labelHalo);
    expect(fake.layers.get(LAYERS.routeLabels)?.layout['text-font']).toEqual(['Font']);
    // A stop passed may be crowded out: it moves to a free side of its dot first.
    expect(fake.layers.get(LAYERS.routePassLabels)?.layout['text-variable-anchor']).toBe(NAME_SIDES);

    const ride: RouteFeature = {
      type: 'Feature',
      properties: { color: '#ff0000', walk: false },
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 0],
        ],
      },
    };
    const stop = pointFeature([0, 0], { kind: 'board' as const, color: '#ff0000', name: 'A', others: '' });
    layer.update([ride], [stop]);
    expect(fake.data.get(SOURCES.route)).toEqual({ type: 'FeatureCollection', features: [ride] });
    expect(fake.data.get(SOURCES.routeStops)).toEqual({ type: 'FeatureCollection', features: [stop] });
    layer.update([], []);
    expect(fake.data.get(SOURCES.route)).toEqual({ type: 'FeatureCollection', features: [] });
  });

  test("names a stop as every label on the map does: its names in other languages under its name, in the basemap's italic", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new RouteLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    for (const labels of [LAYERS.routeLabels, LAYERS.routePassLabels])
      expect(sectionLooks(labelSections(fake.layers.get(labels)?.layout['text-field'], { name: 'A', others: 'Á' }))).toEqual([
        ['A', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.light.otherNamesLabel)],
      ]);
  });
});
