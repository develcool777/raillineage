import { NetworkFacts } from '@raillineage/engine/facts.service';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { asCity, planId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import type { LayerSpecification } from 'maplibre-gl';
import { describe, expect, test } from 'vitest';
import { BASEMAP_BUILDINGS } from '../../../src/layers/buildings.constants';
import { SOURCES } from '../../../src/layers/ids.constants';
import { MapLayers } from '../../../src/layers/stack.service';
import { CameraDirector } from '../../../src/playback/camera.service';
import { Playback } from '../../../src/playback/playback.service';
import { DEFAULT_MAP_PROPS } from '../../../src/transitMap.constants';
import type { MapProps } from '../../../src/transitMap.types';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import { LAND_LAYER } from '../../support/fakeMap.constants';
import { PLAIN_TEXT } from '../../support/text.constants';

/** Today, for every playback here. */
const TODAY = toTimestamp('2026-01-01');

/** A basemap with land and buildings under the network, as the map's style has. */
const BASEMAP: LayerSpecification[] = [
  LAND_LAYER,
  { id: 'building', type: 'fill', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer, paint: {} },
];

/**
 * A playback of the tiny network wired as `TransitMap` wires it, on a stand-in map, its layers
 * installed, at today.
 *
 * @returns The playback, its props, which a test changes as the app's would, and the stand-in map.
 */
const playbackOn = () => {
  const fake = fakeMap(BASEMAP);
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: TODAY });
  const props: MapProps = { facts, time: facts.playheads.today(), ...DEFAULT_MAP_PROPS, text: PLAIN_TEXT };
  const layers = new MapLayers(
    fake.map,
    () => props.facts,
    () => ({ cursor: 0, time: 0 }),
    () => props.text,
  );
  layers.install();
  // Its camera reads the plan of the network it plays, as the map's does.
  const playback: Playback = new Playback({
    props: () => props,
    camera: new CameraDirector(
      fake.map,
      () => props,
      () => {},
      () => playback.plan,
    ),
    layers,
    minimap: null,
    notify: () => {},
  });
  return { playback, props, fake };
};

describe('Playback', () => {
  test('opens on the facts it is given, at the time given with them', () => {
    const { playback, props } = playbackOn();
    expect(playback.facts).toBe(props.facts);
    expect(playback.position.playhead).toEqual(props.facts.playheads.today());
  });

  test("stands each frame where the props' time has the play: a playhead as it is given, seconds into the schedule as they are", () => {
    const { playback, props } = playbackOn();
    const { playheads } = props.facts;
    props.time = playheads.on(toTimestamp('1950-01-01'));
    playback.frame(0, false);
    expect(playback.position.playhead).toEqual(playheads.on(toTimestamp('1950-01-01')));
    const halfway = playback.schedule.timeOf(playheads.after(1, 0.5));
    props.time = halfway;
    playback.frame(16, false);
    expect(playback.position.seconds).toBe(halfway);
    expect(playback.position.playhead).toMatchObject({ cursor: 1, progress: expect.closeTo(0.5) });
  });

  test('gives the schedule the props play: their network, seen as they see it', () => {
    const { playback, props } = playbackOn();
    const flat = playback.schedule;
    props.viewMode = '3d';
    expect([playback.schedule.view, flat.view]).toEqual(['3d', '2d']);
    const planned = NetworkFacts.create(asCity(tinyNetwork()), { today: TODAY, plan: planId('extension') });
    Object.assign(props, { facts: planned, time: planned.playheads.end() });
    expect(playback.schedule.length).toBeGreaterThan(flat.length);
    expect(playback.facts).toBe(planned);
  });

  test("lets the camera go as the time given jumps, a playhead, and keeps it the plan's as the clock plays on, seconds", () => {
    const { playback, props } = playbackOn();
    const { playheads } = props.facts;
    props.time = playheads.before(1);
    playback.showTime();
    playback.frame(0, false);
    // The clock plays on into change 1, its camera planned as it gets there.
    const from = playback.schedule.timeOf(props.time);
    props.time = playback.schedule.reach(from, from + 0.1);
    playback.showTime();
    expect(playback.plan.following).toBe(true);
    props.time = playheads.after(2);
    playback.showTime();
    expect(playback.plan.following).toBe(false);
  });

  test('draws nothing before the map is ready, and the moment once it is', () => {
    const { playback, fake } = playbackOn();
    playback.frame(0, false);
    expect(fake.sends.get(SOURCES.lines)).toBeUndefined();
    playback.frame(16, true);
    expect(fake.sends.get(SOURCES.lines)).toBe(1);
  });
});
