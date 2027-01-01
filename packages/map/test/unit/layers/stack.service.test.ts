import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, test } from 'vitest';
import { BASEMAP_BUILDINGS, BUILDINGS_OPACITY } from '../../../src/layers/buildings.constants';
import { LAYERS } from '../../../src/layers/ids.constants';
import { MapLayers } from '../../../src/layers/stack.service';
import { atZoom } from '../../../src/layers/style.utils';
import { PALETTES } from '../../../src/layers/theme.constants';
import { TRAIN_STYLE } from '../../../src/layers/trains.constants';
import { SEGMENT_CORNERS, STROKE_VERTEX_FLOATS } from '../../../src/motion/motion.constants';
import type { Mover } from '../../../src/motion/motion.types';
import { rgbOf } from '../../../src/motion/motion.utils';
import { VIEW_TILT_MS } from '../../../src/planning/camera.constants';
import { DEFAULT_MAP_PROPS } from '../../../src/transitMap.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { LAND_LAYER } from '../../support/fakeMap.constants';
import { playbackOf } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/** A basemap with land and buildings, as the default one has. */
const BASEMAP: LayerSpecification[] = [
  LAND_LAYER,
  { id: 'building', type: 'fill', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer, paint: {} },
];

/** A train of one segment on the red line. */
const TRAIN: Mover = {
  path: [
    [0, 51.5],
    [0.001, 51.5],
  ],
  color: '#ff0000',
  slot: 0,
  group: 'red',
};

/**
 * The layer groups on a stand-in map, installed.
 *
 * @returns The groups and the stand-in.
 */
const installed = () => {
  const fake = fakeMap(BASEMAP);
  const { facts, position } = playbackOf(asCity(tinyNetwork()));
  const layers = new MapLayers(
    fake.map,
    () => facts,
    () => position.shownAt,
    () => PLAIN_TEXT,
  );
  layers.install();
  return { fake, layers };
};

describe('MapLayers', () => {
  test('installs its groups bottom to top: coverage under the buildings, the network, the step, the trains, the stations, a route and a reach', () => {
    const order = [...installed().fake.layers.keys()];
    const places = [
      LAYERS.coverageHeat,
      LAYERS.buildings,
      LAYERS.lines,
      LAYERS.activeLines,
      LAYERS.motion,
      LAYERS.stations,
      LAYERS.routeLine,
      LAYERS.reachTrack,
    ].map(layer => order.indexOf(layer));
    expect(places).toEqual(places.toSorted((first, second) => first - second));
    expect(places).not.toContain(-1);
  });

  test('colours the basemap and every group for a theme', () => {
    const { fake, layers } = installed();
    layers.applyTheme(PALETTES.light, DEFAULT_MAP_PROPS);
    expect(fake.layers.get(LAND_LAYER.id)?.paint['background-color']).toBe(PALETTES.light.background);
    expect(fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-color']).toBe(PALETTES.light.standingBuilding);
    expect(fake.light.current).toMatchObject({ color: PALETTES.light.buildingLight, intensity: PALETTES.light.buildingLightIntensity });
    layers.motion.show('trains', [TRAIN]);
    fake.paint();
    expect((fake.webgl.draws.at(-1)?.uniforms.u_colors as number[]).slice(-3)).toEqual(rgbOf(PALETTES.light.trainBody));
  });

  test("shows the basemap bare and whole, the map's own buildings, drawn from its tiles, left as they stand", () => {
    const { fake, layers } = installed();
    const visibility = () => ['building', LAYERS.buildings].map(id => fake.layers.get(id)?.layout.visibility);
    layers.showBasemap({ streetLabels: true, basemap: 'bare' });
    expect(visibility()).toEqual(['none', 'none']);
    layers.showBasemap({ streetLabels: true, basemap: 'full' });
    expect(visibility()).toEqual(['visible', 'none']);
  });

  test('stands the buildings and the trains up and lays them down', () => {
    const { fake, layers } = installed();
    layers.applyTheme(PALETTES.dark, DEFAULT_MAP_PROPS);
    layers.motion.show('trains', [TRAIN]);
    /**
     * The buildings' opacity, and how high the trains' roofs are drawn next.
     *
     * @returns Both.
     */
    const stood = () => {
      fake.webgl.draws.length = 0;
      fake.paint();
      return [fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-opacity'], (fake.webgl.draws.at(-1)?.uniforms.u_rises as number[]).at(-1)];
    };
    /**
     * Stands them or lays them down, and the buildings' fade run its length on the frames' clock.
     *
     * @param standing - Whether they stand.
     */
    const stand = (standing: boolean) => {
      layers.stand(standing);
      layers.buildings.draw(0, null);
      layers.buildings.draw(VIEW_TILT_MS, null);
    };
    stand(true);
    expect(stood()).toEqual([BUILDINGS_OPACITY, atZoom(TRAIN_STYLE.risePx, fake.view.zoom)]);
    stand(false);
    expect(stood()).toEqual([0, 0]);
  });

  test('fades the network and its stations behind what is over it, whatever the lines in focus; else brings those forward', () => {
    const { fake, layers } = installed();
    layers.applyTheme(PALETTES.dark, DEFAULT_MAP_PROPS);
    layers.motion.show('trains', [TRAIN, { ...TRAIN, group: 'blue' }]);
    /**
     * How many trains the map draws next.
     *
     * @returns How many.
     */
    const trainsDrawn = () => {
      fake.webgl.uploads.length = 0;
      fake.paint();
      return (fake.webgl.uploads[0] ?? 0) / (SEGMENT_CORNERS.length * STROKE_VERTEX_FLOATS);
    };
    layers.applyBackdrop(true, [lineId('red')]);
    expect(trainsDrawn()).toBe(0);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-opacity']).toEqual(['*', 0, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
    layers.applyBackdrop(false, [lineId('red')]);
    expect(trainsDrawn()).toBe(1);
    expect(fake.layers.get(LAYERS.labels)?.paint['text-opacity']).toEqual(['*', 1, ['coalesce', ['feature-state', 'labelOpacity'], 1]]);
    layers.applyBackdrop(false, null);
    expect(trainsDrawn()).toBe(2);
  });
});
