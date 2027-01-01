import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, test } from 'vitest';
import { BASEMAP_BUILDINGS, BUILDINGS_FADE_MS, BUILDINGS_LIGHT_POSITION, BUILDINGS_OPACITY } from '../../../src/layers/buildings.constants';
import { BuildingsLayer } from '../../../src/layers/buildings.service';
import { LAYERS } from '../../../src/layers/ids.constants';
import { PALETTES } from '../../../src/layers/theme.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';

/** A basemap with buildings, as the default one has. */
const WITH_BUILDINGS: LayerSpecification[] = [
  { id: 'building', type: 'fill', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer, paint: {} },
];

describe('BuildingsLayer', () => {
  test("stands the basemap's buildings up, rising with the zoom, coloured and lit as the theme has them, and lays them down, fading in and out", () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.dark);
    const buildings = fake.layers.get(LAYERS.buildings);
    expect(buildings).toMatchObject({ type: 'fill-extrusion', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer });
    expect(buildings?.layout.visibility).toBe('none');
    expect(buildings?.paint['fill-extrusion-opacity-transition']).toEqual({ duration: BUILDINGS_FADE_MS, delay: 0 });
    expect(buildings?.paint['fill-extrusion-color']).toBe(PALETTES.dark.standingBuilding);
    // Lit from a side fixed to the map, so a wall keeps its shade as the camera turns.
    expect(fake.light.current).toEqual({
      anchor: 'map',
      position: BUILDINGS_LIGHT_POSITION,
      color: PALETTES.dark.buildingLight,
      intensity: PALETTES.dark.buildingLightIntensity,
    });
    // A building the basemap gives no height stands on the ground: never a null for MapLibre to warn of.
    expect(buildings?.paint['fill-extrusion-height']).toEqual(['interpolate', ['linear'], ['zoom'], 13, 0, 15, ['coalesce', ['get', 'render_height'], 0]]);
    expect(buildings?.paint['fill-extrusion-base']).toEqual(['interpolate', ['linear'], ['zoom'], 13, 0, 15, ['coalesce', ['get', 'render_min_height'], 0]]);
    layer.show(true);
    expect([buildings?.layout.visibility, buildings?.paint['fill-extrusion-opacity']]).toEqual(['visible', BUILDINGS_OPACITY]);
    // Fading out, they stay in the style: faded, MapLibre draws none.
    layer.show(false);
    expect([buildings?.layout.visibility, buildings?.paint['fill-extrusion-opacity']]).toEqual(['visible', 0]);
  });

  test('has none on a basemap without buildings, and asks nothing of it', () => {
    const fake = fakeMap();
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    layer.show(true);
    expect([fake.layers.has(LAYERS.buildings), fake.light.current]).toEqual([false, null]);
  });
});
