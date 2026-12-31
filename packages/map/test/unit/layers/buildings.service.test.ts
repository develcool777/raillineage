import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, test, vi } from 'vitest';
import { BASEMAP_BUILDINGS, BUILDINGS_LIGHT_POSITION, BUILDINGS_OPACITY } from '../../../src/layers/buildings.constants';
import { BuildingsLayer } from '../../../src/layers/buildings.service';
import { LAYERS } from '../../../src/layers/ids.constants';
import { PALETTES } from '../../../src/layers/theme.constants';
import { VIEW_TILT_MS } from '../../../src/planning/camera.constants';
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

  test("fades them in on the frames' clock as they stand, from the frame it starts on, over the tilt's time, eased as it is; out again from wherever they stood", () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    const shown = () => fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-opacity'];
    const visibility = () => fake.layers.get(LAYERS.buildings)?.layout.visibility;
    layer.show(true);
    expect([visibility(), shown(), layer.fading]).toEqual(['none', 0, true]);
    layer.draw(1000, null);
    expect([visibility(), shown()]).toEqual(['none', 0]);
    // Drawn from the first frame they rise on.
    layer.draw(1000 + VIEW_TILT_MS / 2, null);
    expect(visibility()).toBe('visible');
    expect(shown()).toBeCloseTo(BUILDINGS_OPACITY * easedAt(0.5));
    layer.draw(1000 + VIEW_TILT_MS, null);
    expect([shown(), layer.fading]).toEqual([BUILDINGS_OPACITY, false]);
    // Laid down, then stood up again half-way: back up from where they had got.
    layer.show(false);
    layer.draw(5000, null);
    layer.draw(5000 + VIEW_TILT_MS / 4, null);
    const partWay = shown() as number;
    expect(partWay).toBeLessThan(BUILDINGS_OPACITY);
    layer.show(true);
    layer.draw(6000, null);
    expect(shown()).toBe(partWay);
    layer.draw(6000 + VIEW_TILT_MS, null);
    expect(shown()).toBe(BUILDINGS_OPACITY);
    // Asked to stand as they do, nothing to fade.
    layer.show(true);
    expect(layer.fading).toBe(false);
    // Faded out, they stay in the style: MapLibre draws none.
    layer.show(false);
    layer.draw(9000, null);
    layer.draw(9000 + VIEW_TILT_MS, null);
    expect([visibility(), shown(), layer.fading]).toEqual(['visible', 0, false]);
  });

  test("stand as far as a film has them at its time, later or earlier, however long since a frame, a fade on the frames' clock let go", () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    const shown = () => fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-opacity'];
    const visibility = () => fake.layers.get(LAYERS.buildings)?.layout.visibility;
    // Lying down as a film opens flat: MapLibre draws none.
    layer.draw(1000, 0);
    expect([visibility(), shown()]).toEqual(['none', 0]);
    layer.show(true);
    layer.draw(1000, 0.5);
    expect([visibility(), shown(), layer.fading]).toEqual(['visible', BUILDINGS_OPACITY * 0.5, false]);
    layer.draw(1000, 0.25);
    expect(shown()).toBe(BUILDINGS_OPACITY * 0.25);
    layer.draw(60_000, 1);
    expect(shown()).toBe(BUILDINGS_OPACITY);
    // Its film let go, they stand where it left them.
    layer.draw(61_000, null);
    expect([shown(), layer.fading]).toEqual([BUILDINGS_OPACITY, false]);
  });

  test('sets their opacity only as it changes: a frame drawn again at its time asks MapLibre, which takes any value set as a change to paint, for none', () => {
    const fake = fakeMap(WITH_BUILDINGS);
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    const painted = vi.spyOn(fake.map, 'setPaintProperty');
    layer.show(true);
    for (const now of [1000, 1000, 1000 + VIEW_TILT_MS / 2, 1000 + VIEW_TILT_MS / 2, 1000 + VIEW_TILT_MS, 1000 + VIEW_TILT_MS]) layer.draw(now, null);
    for (const standing of [0.5, 0.5]) layer.draw(5000, standing);
    expect(painted.mock.calls).toEqual([
      [LAYERS.buildings, 'fill-extrusion-opacity', BUILDINGS_OPACITY * easedAt(0.5)],
      [LAYERS.buildings, 'fill-extrusion-opacity', BUILDINGS_OPACITY],
      [LAYERS.buildings, 'fill-extrusion-opacity', BUILDINGS_OPACITY * 0.5],
    ]);
  });

  test('has none on a basemap without buildings, and asks nothing of it, a frame neither', () => {
    const fake = fakeMap();
    const layer = new BuildingsLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    layer.show(true);
    layer.draw(1000, null);
    layer.draw(2000, 1);
    expect([fake.layers.has(LAYERS.buildings), fake.light.current, layer.fading]).toEqual([false, null, false]);
  });
});
