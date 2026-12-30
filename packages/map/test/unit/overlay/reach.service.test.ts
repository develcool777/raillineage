import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { StationId } from '@raillineage/parser/network.types';
import { asCity, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { describe, expect, test } from 'vitest';
import { LAYERS, NAME_SIDES, SOURCES } from '../../../src/layers/ids.constants';
import type { ReachTrackFeature } from '../../../src/layers/snapshot.types';
import { pointFeature } from '../../../src/layers/snapshot.utils';
import { PALETTES } from '../../../src/layers/theme.constants';
import { reachStops, reachTrack } from '../../../src/overlay/overlay.utils';
import { ReachLayer } from '../../../src/overlay/reach.service';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { labelSections, mapColor, sectionLooks } from '../../support/label.utils';
import { networkNow, playbackOf, standAt } from '../../support/playback.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/** How far one gets from A in 1955, when red runs A–B–C–D, the network it is found on, and its stations' names then. */
const reachFromA = () => {
  const playback = playbackOf(asCity(tinyNetwork()));
  standAt(playback, playback.facts.playheads.on(toTimestamp('1955-01-01')));
  const now = networkNow(playback);
  return { playback, reach: now.reach(stationId('a'))!, names: (station: StationId) => now.names(station) };
};

describe('ReachLayer', () => {
  test('draws the track and stations reached, the start named apart, and clears them', () => {
    const fake = fakeMap();
    const layer = new ReachLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.light);
    expect(fake.layers.get(LAYERS.reachStops)?.paint['circle-stroke-color']).toBe(PALETTES.light.labelHalo);
    for (const labels of [LAYERS.reachLabels, LAYERS.reachOriginLabel]) expect(fake.layers.get(labels)?.paint['text-color']).toBe(PALETTES.light.label);
    expect(fake.layers.get(LAYERS.reachOriginLabel)?.filter).toEqual(['get', 'origin']);
    // A station reached may be crowded out: it moves to a free side of its dot first.
    expect(fake.layers.get(LAYERS.reachLabels)?.layout['text-variable-anchor']).toBe(NAME_SIDES);

    const track: ReachTrackFeature = {
      type: 'Feature',
      properties: { color: '#0a0' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 0],
        ],
      },
    };
    const start = pointFeature([0, 0], { color: '#0a0', label: 'A', others: '', minutes: 0, origin: true });
    layer.update([track], [start]);
    expect(fake.data.get(SOURCES.reachTrack)).toEqual({ type: 'FeatureCollection', features: [track] });
    expect(fake.data.get(SOURCES.reachStops)).toEqual({ type: 'FeatureCollection', features: [start] });
    layer.update([], []);
    expect(fake.data.get(SOURCES.reachStops)).toEqual({ type: 'FeatureCollection', features: [] });
  });

  test('draws a reach found on a network: features the map can draw, with what its layers read', () => {
    const fake = fakeMap();
    const layer = new ReachLayer(fake.map);
    layer.install(['Font']);
    const { playback, reach, names } = reachFromA();
    const track = reachTrack(playback.facts, reach);
    layer.update(track, reachStops(playback.facts, names, reach, PLAIN_TEXT.reached));
    // The stand-in map checked what it was sent.
    expect(fake.sends.get(SOURCES.reachTrack)).toBe(1);
  });

  test("names a station as every label on the map does: its names in other languages under its name and time, in the basemap's italic", () => {
    const fake = fakeMap([{ id: 'water-name', type: 'symbol', source: 'tiles', layout: { 'text-font': ['Basemap Italic'] } }]);
    const layer = new ReachLayer(fake.map);
    layer.install(['Font']);
    layer.applyPalette(PALETTES.dark);
    for (const labels of [LAYERS.reachLabels, LAYERS.reachOriginLabel])
      expect(sectionLooks(labelSections(fake.layers.get(labels)?.layout['text-field'], { label: 'A · 4 min', others: 'Á' }))).toEqual([
        ['A · 4 min', '', 1, ''],
        ['\nÁ', 'Basemap Italic', 0.85, mapColor(PALETTES.dark.otherNamesLabel)],
      ]);
  });
});
