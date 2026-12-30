import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, test, vi } from 'vitest';
import { BASEMAP_BUILDINGS, BUILDINGS_FADE_MS, BUILDINGS_LIGHT_POSITION, BUILDINGS_OPACITY } from '../../../src/layers/buildings.constants';
import { BuildingsLayer } from '../../../src/layers/buildings.service';
import { LAYERS } from '../../../src/layers/ids.constants';
import { PALETTES } from '../../../src/layers/theme.constants';
import { easedAt } from '../../../src/planning/flight.utils';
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
    // MapLibre eases none of it: each frame draws its fade.
    expect(buildings?.paint['fill-extrusion-opacity-transition']).toBeUndefined();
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
  });

  test("fades them in on the frames' clock as they stand, from the frame it starts on, eased as the tilt is; out again from wherever they stood", () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    const shown = () => fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-opacity'];
    layer.show(true);
    expect([fake.layers.get(LAYERS.buildings)?.layout.visibility, shown(), layer.fading]).toEqual(['visible', 0, true]);
    layer.draw(1000);
    expect(shown()).toBe(0);
    layer.draw(1000 + BUILDINGS_FADE_MS / 2);
    expect(shown()).toBeCloseTo(BUILDINGS_OPACITY * easedAt(0.5));
    layer.draw(1000 + BUILDINGS_FADE_MS);
    expect([shown(), layer.fading]).toEqual([BUILDINGS_OPACITY, false]);
    // Laid down, then stood up again half-way: back up from where they had got.
    layer.show(false);
    layer.draw(5000);
    layer.draw(5000 + BUILDINGS_FADE_MS / 4);
    const partWay = shown() as number;
    expect(partWay).toBeLessThan(BUILDINGS_OPACITY);
    layer.show(true);
    layer.draw(6000);
    expect(shown()).toBe(partWay);
    layer.draw(6000 + BUILDINGS_FADE_MS);
    expect(shown()).toBe(BUILDINGS_OPACITY);
    // Asked to stand as they do, nothing to fade.
    layer.show(true);
    expect(layer.fading).toBe(false);
    // Faded out, they stay in the style: MapLibre draws none.
    layer.show(false);
    layer.draw(9000);
    layer.draw(9000 + BUILDINGS_FADE_MS);
    expect([fake.layers.get(LAYERS.buildings)?.layout.visibility, shown(), layer.fading]).toEqual(['visible', 0, false]);
  });

  test('sets their opacity only as it changes: a frame drawn again at its time asks MapLibre, which takes any value set as a change to paint, for none', () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    const painted = vi.spyOn(fake.map, 'setPaintProperty');
    layer.show(true);
    for (const now of [1000, 1000, 1000 + BUILDINGS_FADE_MS / 2, 1000 + BUILDINGS_FADE_MS / 2, 1000 + BUILDINGS_FADE_MS, 1000 + BUILDINGS_FADE_MS])
      layer.draw(now);
    expect(painted.mock.calls).toEqual([
      [LAYERS.buildings, 'fill-extrusion-opacity', BUILDINGS_OPACITY * easedAt(0.5)],
      [LAYERS.buildings, 'fill-extrusion-opacity', BUILDINGS_OPACITY],
    ]);
  });

  test('has none on a basemap without buildings, and asks nothing of it, a frame neither', () => {
    const fake = fakeMap();
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    layer.show(true);
    layer.draw(1000);
    expect([fake.layers.has(LAYERS.buildings), fake.light.current, layer.fading]).toEqual([false, null, false]);
  });
});
