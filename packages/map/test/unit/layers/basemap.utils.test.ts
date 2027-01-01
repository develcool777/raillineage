import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { describe, expect, test } from 'vitest';
import { basemapFont, basemapItalicFont, basemapOptions, guardMissingNumbers, recolorBasemap, showBasemap } from '../../../src/layers/basemap.utils';
import { DEFAULT_BASEMAP, FALLBACK_FONT, MISSING_NUMBER, PALETTES } from '../../../src/layers/theme.constants';
import type { BasemapShown } from '../../../src/layers/theme.types';
import { fakeMap } from '../../support/factories/fakeMap.utils';

/** A few layers of an OpenMapTiles basemap, one of each kind recoloured, and one of the overlay's. */
const STYLE = [
  { id: 'background', type: 'background' },
  { id: 'water', type: 'fill', source: 'tiles', 'source-layer': 'water' },
  { id: 'park', type: 'fill', source: 'tiles', 'source-layer': 'park' },
  { id: 'building', type: 'fill', source: 'tiles', 'source-layer': 'building' },
  { id: 'landuse', type: 'fill', source: 'tiles', 'source-layer': 'landuse' },
  { id: 'building-3d', type: 'fill-extrusion', source: 'tiles', 'source-layer': 'building' },
  { id: 'river', type: 'line', source: 'tiles', 'source-layer': 'waterway' },
  { id: 'border', type: 'line', source: 'tiles', 'source-layer': 'boundary' },
  { id: 'railway', type: 'line', source: 'tiles', 'source-layer': 'transportation' },
  { id: 'road-motorway', type: 'line', source: 'tiles', 'source-layer': 'transportation' },
  { id: 'road-minor', type: 'line', source: 'tiles', 'source-layer': 'transportation', filter: ['<=', ['get', 'rank'], 3] },
  { id: 'runway', type: 'line', source: 'tiles', 'source-layer': 'aeroway' },
  { id: 'poi', type: 'symbol', source: 'tiles', 'source-layer': 'poi' },
  { id: 'place', type: 'symbol', source: 'tiles', 'source-layer': 'place', layout: { 'text-font': ['Basemap Sans'] } },
  { id: 'hillshade', type: 'hillshade', source: 'dem' },
  { id: 'rt-lines', type: 'line', source: 'rt-lines' },
  { id: 'rt-names', type: 'symbol', source: 'rt-lines' },
] as LayerSpecification[];

/** The basemap as a map shows it unless set otherwise: all of the city, its streets and places named. */
const FULL: BasemapShown = { streetLabels: true, basemap: 'full' };

describe('BasemapUtils', () => {
  describe('basemapOptions', () => {
    test('takes the default basemap, its own easing of paint values gone and the rest of it as it is, and fades no label as it is placed', () => {
      const options = basemapOptions();
      const style: StyleSpecification = { version: 8, sources: {}, layers: STYLE, transition: { duration: 300, delay: 50 } };
      expect(options.style).toBe(DEFAULT_BASEMAP);
      expect(options.fadeDuration).toBe(0);
      expect(options.transformStyle?.(undefined, style)).toEqual({ ...style, transition: { duration: 0, delay: 0 } });
    });
  });

  describe('guardMissingNumbers', () => {
    test('gives a compared value a stand-in that fails the comparison as a missing one does', () => {
      expect(guardMissingNumbers(['<=', ['get', 'ref_length'], 6])).toEqual(['<=', ['coalesce', ['get', 'ref_length'], MISSING_NUMBER], 6]);
      expect(guardMissingNumbers(['>', ['get', 'rank'], 2])).toEqual(['>', ['coalesce', ['get', 'rank'], -MISSING_NUMBER], 2]);
      expect(guardMissingNumbers(['<', 3, ['get', 'rank']])).toEqual(['<', 3, ['coalesce', ['get', 'rank'], -MISSING_NUMBER]]);
    });

    test('guards a comparison inside an "all"', () => {
      const filter = ['all', ['<=', ['get', 'ref_length'], 6], ['match', ['get', 'network'], ['a'], true, false]];
      expect(guardMissingNumbers(filter)).toEqual([
        'all',
        ['<=', ['coalesce', ['get', 'ref_length'], MISSING_NUMBER], 6],
        ['match', ['get', 'network'], ['a'], true, false],
      ]);
    });

    test('hands back the very filter where nothing needs guarding, a guarded one too', () => {
      const plain = ['==', ['get', 'class'], 'motorway'];
      expect(guardMissingNumbers(plain)).toBe(plain);
      const guarded = guardMissingNumbers(['<=', ['get', 'ref_length'], 6]);
      expect(guardMissingNumbers(guarded)).toBe(guarded);
    });
  });

  describe('recolorBasemap', () => {
    test('colours each layer by what it draws, hides points of interest, leaves the overlay be, and guards the filters', () => {
      const fake = fakeMap(STYLE);
      const palette = PALETTES.dark;
      recolorBasemap(fake.map, palette, FULL);
      const paint = (id: string) => fake.layers.get(id)?.paint;
      expect(paint('background')).toEqual({ 'background-color': palette.background });
      expect(paint('water')?.['fill-color']).toBe(palette.water);
      expect(paint('park')?.['fill-color']).toBe(palette.green);
      expect(paint('building')?.['fill-color']).toBe(palette.building);
      expect(paint('landuse')?.['fill-outline-color']).toBe(palette.landuse);
      expect(paint('building-3d')).toEqual({ 'fill-extrusion-color': palette.building });
      expect(paint('river')?.['line-color']).toBe(palette.water);
      expect(paint('border')?.['line-color']).toBe(palette.boundary);
      expect(paint('railway')?.['line-color']).toBe(palette.rail);
      expect(paint('road-motorway')?.['line-color']).toBe(palette.majorRoad);
      expect(paint('road-minor')?.['line-color']).toBe(palette.road);
      expect(fake.layers.get('road-minor')?.filter).toEqual(['<=', ['coalesce', ['get', 'rank'], MISSING_NUMBER], 3]);
      expect(fake.layers.get('poi')?.layout.visibility).toBe('none');
      expect(paint('place')).toEqual({ 'text-color': palette.basemapText, 'text-halo-color': palette.basemapHalo, 'icon-opacity': 0 });
      expect(paint('hillshade')).toEqual({});
      expect(paint('rt-lines')).toEqual({});
    });

    test('hides every label for the minimap', () => {
      const fake = fakeMap(STYLE);
      recolorBasemap(fake.map, PALETTES.light, { ...FULL, streetLabels: false });
      expect(fake.layers.get('place')?.layout.visibility).toBe('none');
    });
  });

  describe('showBasemap', () => {
    test("hides the basemap's street and place names and shows them again, never its points of interest or the network's own names", () => {
      const fake = fakeMap(STYLE);
      recolorBasemap(fake.map, PALETTES.dark, FULL);
      const visibility = () => ['place', 'poi', 'rt-names'].map(id => fake.layers.get(id)?.layout.visibility);
      showBasemap(fake.map, { ...FULL, streetLabels: false });
      expect(visibility()).toEqual(['none', 'none', undefined]);
      showBasemap(fake.map, FULL);
      expect(visibility()).toEqual(['visible', 'none', undefined]);
    });

    test("shows the city's land and water alone on a bare basemap, its roads, rails, buildings, borders, airports and names hidden, street names asked for or not, and all of it again on a full one", () => {
      const fake = fakeMap(STYLE);
      recolorBasemap(fake.map, PALETTES.dark, { ...FULL, basemap: 'bare' });
      const detail = ['building', 'building-3d', 'border', 'railway', 'road-motorway', 'road-minor', 'runway', 'place'];
      const ground = ['background', 'water', 'park', 'landuse', 'river', 'hillshade', 'rt-lines', 'rt-names'];
      const visibility = (ids: string[]) => ids.map(id => fake.layers.get(id)?.layout.visibility);
      /** The ground's layers whose visibility was set: none, as they are left as the style has them. */
      const groundSet = () => ground.filter(id => fake.layers.get(id)?.layout.visibility !== undefined);
      expect(visibility(detail)).toEqual(detail.map(() => 'none'));
      expect(groundSet()).toEqual([]);
      showBasemap(fake.map, FULL);
      expect(visibility(detail)).toEqual(detail.map(() => 'visible'));
      expect(visibility(['poi'])).toEqual(['none']);
      expect(groundSet()).toEqual([]);
    });
  });

  describe('basemapFont', () => {
    test("takes the basemap's own upright font, not its italic first, or a fallback where it has no labels", () => {
      expect(basemapFont(fakeMap(STYLE).map)).toEqual(['Basemap Sans']);
      const water = { id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } } as LayerSpecification;
      expect(basemapFont(fakeMap([water, ...STYLE]).map)).toEqual(['Basemap Sans']);
      expect(basemapFont(fakeMap().map)).toEqual(FALLBACK_FONT);
    });
  });

  describe('basemapItalicFont', () => {
    test("takes the basemap's own italic, or its upright font where it has none", () => {
      const italic = { id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } } as LayerSpecification;
      expect(basemapItalicFont(fakeMap([...STYLE, italic]).map)).toEqual(['Basemap Italic']);
      expect(basemapItalicFont(fakeMap(STYLE).map)).toEqual(['Basemap Sans']);
    });
  });
});
