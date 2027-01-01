import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { PlanId } from '@raillineage/parser/network.types';
import { asCity, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { byCodeUnits } from '@raillineage/utils/text.utils';
import { describe, expect, test, vi } from 'vitest';
import { FrameRenderer } from '../../../src/layers/frame.service';
import { LAYERS, SOURCES } from '../../../src/layers/ids.constants';
import { ActiveStepLayer, NetworkLayer } from '../../../src/layers/network.service';
import { PillLayer } from '../../../src/layers/pills.service';
import type { FeatureCollection, LineFeature, NetworkSnapshot, PauseProperties, PointFeature, StationProperties } from '../../../src/layers/snapshot.types';
import { StationLayer } from '../../../src/layers/stations.service';
import { PALETTES } from '../../../src/layers/theme.constants';
import { TRAIN_STYLE } from '../../../src/layers/trains.constants';
import { MotionLayer } from '../../../src/motion/motion.service';
import { PAUSE_MARKS_FADE } from '../../../src/steps/animation.constants';
import { fakeMap } from '../../support/factories/fakeMap.utils';
import type { Playback } from '../../support/playback.types';
import { playbackOf, playOn, standAt, startNext } from '../../support/playback.utils';
import { stretchIn } from '../../support/stepFrames.utils';
import { PLAIN_TEXT } from '../../support/text.constants';

/**
 * The tiny network's frames drawn on a stand-in map, on a date, with a minimap that keeps what it is sent.
 *
 * @param date - The date shown; its plan's end, with a plan.
 * @param plan - One of its plans to build on it.
 * @returns The frames, the map, the playback, which a test moves on and may see another way, the stations' layer, and what the minimap was sent.
 */
const framesOn = (date: string, plan?: PlanId) => {
  const playback = playbackOf(asCity(tinyNetwork()), { ...(plan && { plan }) });
  standAt(playback, plan ? playback.facts.playheads.end() : playback.facts.playheads.on(toTimestamp(date)));
  const fake = fakeMap();
  const network = new NetworkLayer(fake.map);
  const activeStep = new ActiveStepLayer(fake.map);
  const stations = new StationLayer(
    fake.map,
    station => playback.facts.coordinateOf(station),
    station => ({ name: station, otherNames: [] }),
    (first, second) => first.localeCompare(second),
  );
  const motion = new MotionLayer(fake.map, { trains: TRAIN_STYLE });
  const pills = new PillLayer(fake.map);
  for (const layer of [network, activeStep, motion, stations, pills]) layer.install(['Font']);
  motion.applyPalette(PALETTES.dark);
  const trainsOn = { shown: false };
  const minimap = { networks: [] as Pick<NetworkSnapshot, 'lines' | 'planned'>[], active: [] as FeatureCollection<LineFeature>[], flushes: [] as number[] };
  const frames = new FrameRenderer({
    ...playback,
    network,
    activeStep,
    stations,
    pills,
    motion,
    showTrains: () => trainsOn.shown,
    minimap: {
      setNetwork: snapshot => {
        minimap.networks.push(snapshot);
      },
      setActive: lines => {
        minimap.active.push(lines);
      },
      flush: now => {
        minimap.flushes.push(now);
      },
    },
    baseColor: line => playback.facts.colorOf(line).light,
    text: () => PLAIN_TEXT,
  });
  return { frames, fake, playback, stations, minimap, trainsOn };
};

/**
 * How each feature of a source looks, by its id: its feature state, each value to a millionth.
 *
 * @param fake - The stand-in map.
 * @param source - The source.
 * @returns The looks.
 */
const looksIn = (fake: ReturnType<typeof fakeMap>, source: string): Record<string, Record<string, number>> =>
  Object.fromEntries(
    fake
      .featuresIn<PointFeature<{ id: string }>>(source)
      .map(({ properties: { id } }) => [
        id,
        Object.fromEntries(Object.entries(fake.states.get(`${source}|${id}`) ?? {}).map(([name, value]) => [name, Math.round(value * 1e6) / 1e6])),
      ]),
  );

/** How many times each source was sent data, by source. */
const sendsOf = (fake: ReturnType<typeof fakeMap>) => Object.fromEntries(fake.sends);

/**
 * Starts the first step of a kind and runs it into its drawing, a frame drawn on the way.
 *
 * @param kind - The kind of change.
 * @param date - The date shown before it.
 * @returns The frames and what they draw on, the step, and the frame time reached.
 */
const drawingStepOf = (kind: 'identity' | 'open', date: string) => {
  const drawn = framesOn(date);
  const { frames, playback } = drawn;
  const step = playback.facts.changes().find(candidate => candidate.kind === kind)!;
  standAt(playback, playback.facts.playheads.before(step.index));
  frames.draw(0, null);
  playOn(playback, 1 / 60);
  for (let tick = 0; tick < 200 && playback.position.progress < 0.3; tick++) playOn(playback, 1 / 60);
  frames.draw(16, null);
  return { ...drawn, step, now: 16 };
};

describe('FrameRenderer', () => {
  test('moves no trains until turned on, then every frame, never a source sent the map; and takes them off once turned off', () => {
    const { frames, fake, trainsOn } = framesOn('1935-01-01');
    /**
     * What the map draws next, as many vertices as each stroke of the trains takes.
     *
     * @returns The trains' vertices.
     */
    const painted = () => {
      fake.webgl.draws.length = 0;
      fake.paint();
      return fake.webgl.draws.at(0)?.count ?? 0;
    };
    frames.draw(0, null);
    expect(painted()).toBe(0);

    trainsOn.shown = true;
    frames.draw(1000, null);
    const repaints = fake.repaints();
    expect(painted()).toBeGreaterThan(0);
    frames.draw(1016, null);
    expect(fake.repaints()).toBe(repaints + 1);
    expect([...fake.data.keys()].filter(source => source.includes('train'))).toEqual([]);

    trainsOn.shown = false;
    frames.draw(2000, null);
    expect(painted()).toBe(0);
    const cleared = fake.repaints();
    frames.draw(3000, null);
    expect(fake.repaints()).toBe(cleared);
  });

  test('draws the network and its stations once, then sends the map nothing while nothing changes', () => {
    const { frames, fake, minimap } = framesOn('1935-01-01');
    frames.draw(0, null);
    expect(fake.sends.get(SOURCES.lines)).toBe(1);
    expect(fake.sends.get(SOURCES.stations)).toBe(1);
    expect(minimap.networks).toHaveLength(1);
    const after = sendsOf(fake);
    for (let frame = 1; frame <= 60; frame++) frames.draw(frame * 16, null);
    expect(sendsOf(fake)).toEqual(after);
    expect(fake.sends.get(SOURCES.active)).toBeUndefined();
  });

  test("shows the minimap a plan's track as the map does, dashed apart from the built lines", () => {
    const { frames, fake, minimap } = framesOn('', planId('extension'));
    frames.draw(0, null);
    const planned = fake.data.get(SOURCES.planned) as FeatureCollection<LineFeature>;
    expect(planned.features).not.toEqual([]);
    expect(minimap.networks.at(-1)?.planned).toEqual(planned);
  });

  test('plays a step frame by frame, counting its new stations, and clears it from the map and the minimap once it ends', () => {
    const { frames, fake, playback, minimap } = framesOn('1905-01-01');
    frames.draw(0, null);
    startNext(playback);
    const revealed: number[] = [];
    let now = 0;
    for (let tick = 0; tick < 2000 && playback.position.step; tick++) {
      now += 16;
      playOn(playback, 1 / 60);
      const outcome = frames.draw(now, null);
      if (outcome.revealed !== null) revealed.push(outcome.revealed);
    }
    // Red reaches D (C is not yet a stop on it), counted from none as the step starts.
    expect(revealed).toEqual([1]);
    // The growing piece each frame; the track drawn whole only as each segment is done (B – C, C – D), and cleared.
    expect(fake.sends.get(SOURCES.growing)).toBeGreaterThan(10);
    expect(fake.sends.get(SOURCES.active)).toBe(3);
    expect(minimap.active.at(-1)?.features).toEqual([]);
    expect(minimap.active.some(drawing => drawing.features.length > 0)).toBe(true);
    // The step over, nothing of it moves: nothing more is sent.
    for (let tick = 1; tick <= 200; tick++) frames.draw(now + tick * 16, null);
    const settled = sendsOf(fake);
    frames.draw(now + 201 * 16, null);
    expect(sendsOf(fake)).toEqual(settled);
  });

  test("draws a step's stations as the play's time has them, however it got there: played frame by frame, or jumped to", () => {
    const drawnAt = (reach: (playback: Playback) => void) => {
      const { frames, fake, playback } = framesOn('1905-01-01');
      frames.draw(0, null);
      reach(playback);
      frames.draw(1000, null);
      return { stations: looksIn(fake, SOURCES.stations), pulses: looksIn(fake, SOURCES.pulses), progress: playback.position.progress };
    };
    // Red's 1910 stretch played to just past D, where the front waits as the drawing ends.
    const played = drawnAt(playback => {
      startNext(playback);
      for (let tick = 0; tick < 2000 && playback.position.progress < 0.97; tick++) playOn(playback, 1 / 60);
    });
    const jumped = drawnAt(playback => standAt(playback, playback.facts.playheads.after(1, played.progress)));
    expect(jumped).toEqual(played);
    // D, new to the map, popping in and ringing; B, on it before, whole.
    expect(played.stations.d?.scale).not.toBe(1);
    expect(played.pulses['pulse|d']?.opacity).toBeGreaterThan(0);
    expect(played.stations.b).toMatchObject({ scale: 1, opacity: 1 });
  });

  test('pops in only what a step brings onto the map: a station on it before stays whole as the front sets off from it', () => {
    const { frames, fake, playback } = framesOn('1905-01-01');
    // Red's 1910 stretch a moment out of B, on the map since 1900.
    standAt(playback, playback.facts.playheads.after(1, 0.05));
    frames.draw(0, null);
    expect(looksIn(fake, SOURCES.stations).b).toMatchObject({ scale: 1, opacity: 1 });
  });

  test("counts each step's new stations from none, the next on its date too", () => {
    const { frames, playback } = framesOn('', planId('extension'));
    const { facts } = playback;
    // A plan's changes play back to back, each bringing one station onto the map: E, then F.
    const first = facts.changes().find(change => change.time === null);
    standAt(playback, facts.playheads.before(first!.index));
    frames.draw(0, null);
    const revealed: number[] = [];
    let ended = false;
    for (let tick = 1; tick < 4000 && !ended; tick++) {
      ended = playOn(playback, 1 / 60);
      const outcome = frames.draw(tick * 16, null);
      if (outcome.revealed !== null) revealed.push(outcome.revealed);
    }
    expect(revealed).toEqual([1, 1]);
  });

  test('builds the network under the step again once the cursor moves, by a jump in time too, and not while it stands', () => {
    const { frames, fake, playback } = framesOn('1905-01-01');
    frames.draw(0, null);
    const lines = fake.sends.get(SOURCES.lines);
    standAt(playback, playback.facts.playheads.on(toTimestamp('1935-01-01')));
    frames.draw(16, null);
    frames.draw(32, null);
    expect(fake.sends.get(SOURCES.lines)).toBe(lines! + 1);
  });

  test('draws the step playing again, standing still, once another view plays it otherwise', () => {
    const { frames, fake, playback } = framesOn('1905-01-01');
    const halfway = playback.facts.playheads.after(1, 0.5);
    standAt(playback, halfway);
    frames.draw(0, null);
    frames.draw(16, null);
    const growing = fake.sends.get(SOURCES.growing);
    playback.view = '3d';
    standAt(playback, halfway);
    frames.draw(32, null);
    expect(fake.sends.get(SOURCES.growing)).toBe(growing! + 1);
  });

  test('says when the selected station is not on the map on the date', () => {
    const { frames } = framesOn('1905-01-01');
    expect(frames.draw(0, stationId('a')).selectionGone).toBe(false);
    expect(frames.draw(16, stationId('d')).selectionGone).toBe(true);
    expect(frames.draw(32, null).selectionGone).toBe(false);
  });

  test('keeps a closing stretch solid while the camera gets there, and takes it from the network only as it starts retracting', () => {
    const { frames, fake, playback } = framesOn('1905-01-01');
    const { position } = playback;
    const closure = playback.facts.changes().find(change => change.kind === 'close')!;
    const { segments } = stretchIn(playback.facts.changeOnMap(closure.index));
    const closing = new Set(segments.flatMap(part => part.lines));
    const trackIn = (source: string) =>
      fake
        .featuresIn<LineFeature>(source)
        .filter(feature => feature.properties.line !== '' && closing.has(feature.properties.line))
        .map(feature => feature.geometry.coordinates);
    const track = segments.map(part => playback.facts.trackOf(part.segment).coordinates);
    standAt(playback, playback.facts.playheads.before(closure.index));
    frames.draw(0, null);
    playOn(playback, 1 / 60);
    frames.draw(16, null);
    expect(position.phase).toBe('pre');
    expect(trackIn(SOURCES.lines)).toEqual(expect.arrayContaining(track));
    for (let tick = 0; tick < 200 && position.phase === 'pre'; tick++) playOn(playback, 1 / 60);
    frames.draw(32, null);
    expect(position.phase).toBe('draw');
    expect(trackIn(SOURCES.lines)).not.toEqual(expect.arrayContaining(track));
  });

  test('rings a station as an interchange once the front reaches it with a new line to call there, and not before', () => {
    const { frames, fake, playback } = framesOn('1925-01-01');
    const { position } = playback;
    const blue = playback.facts.changes().find(change => change.kind === 'open' && change.line === 'blue')!;
    const ringed = () =>
      fake
        .featuresIn<PointFeature<StationProperties>>(SOURCES.stations)
        .filter(feature => feature.properties.interchange)
        .map(feature => feature.properties.id)
        .toSorted(byCodeUnits);
    standAt(playback, playback.facts.playheads.before(blue.index));
    frames.draw(0, null);
    playOn(playback, 1 / 60);
    frames.draw(16, null);
    // Pink is drawn as red: B has one line until blue calls there; A and D are linked by their transfer.
    expect([position.phase, ringed()]).toEqual(['pre', ['a', 'd']]);
    for (let tick = 0; tick < 200 && position.phase === 'pre'; tick++) playOn(playback, 1 / 60);
    playOn(playback, 1 / 60);
    frames.draw(32, null);
    // The front sets off from C, which blue runs through without calling until 1960, towards B.
    expect([position.phase, ringed()]).toEqual(['draw', ['a', 'd']]);
    for (let tick = 0; tick < 2000 && position.phase === 'draw'; tick++) playOn(playback, 1 / 60);
    frames.draw(48, null);
    expect([position.phase, ringed()]).toEqual(['hold', ['a', 'b', 'd']]);
  });

  test("shows a spell's marks as its suspension plays: its own none while its colour drains, all once it has held a while", () => {
    const { frames, fake, playback } = framesOn('1935-01-01');
    const { position } = playback;
    const suspension = playback.facts.changes().find(change => change.kind === 'suspend')!;
    const shown = () => fake.layers.get(LAYERS.pills)?.paint['text-opacity'];
    standAt(playback, playback.facts.playheads.before(suspension.index));
    frames.draw(0, null);
    playOn(playback, 1 / 60);
    for (let tick = 0; tick < 400 && (position.phase === 'pre' || position.progress < 0.5); tick++) playOn(playback, 1 / 60);
    frames.draw(16, null);
    expect(position.phase).toBe('draw');
    // Its pill, and its badge beside B, where red still calls.
    expect(
      [SOURCES.pills, SOURCES.interchangePauses].flatMap(source =>
        fake.featuresIn<PointFeature<Pick<PauseProperties, 'stepping'>>>(source).map(feature => feature.properties.stepping),
      ),
    ).toEqual([true, true]);
    expect(shown()).toEqual(['*', 1, ['case', ['get', 'stepping'], expect.closeTo(0), 1]]);
    expect(fake.layers.get(LAYERS.interchangePauseBadges)?.paint['icon-opacity']).toEqual(shown());
    for (let tick = 0; tick < 400 && (position.phase !== 'hold' || position.holdProgress < PAUSE_MARKS_FADE); tick++) playOn(playback, 1 / 60);
    frames.draw(32, null);
    expect(shown()).toEqual(['*', 1, ['case', ['get', 'stepping'], 1, 1]]);
    expect(fake.featuresIn<PointFeature<PauseProperties>>(SOURCES.pills).map(feature => feature.properties.label)).toEqual(['closed until 1945-01-01']);
  });

  test('builds the map again only as a step asks something new of it: a rename, a station, asks nothing', () => {
    const { frames, fake, playback } = framesOn('1924-01-01');
    frames.draw(0, null);
    const lines = fake.sends.get(SOURCES.lines);
    const { index } = startNext(playback);
    expect(playback.facts.changes()[index]?.kind).toBe('rename');
    for (let tick = 1; tick <= 200; tick++) {
      playOn(playback, 1 / 60);
      frames.draw(tick * 16, null);
    }
    expect(playback.position.step).not.toBeNull();
    expect(fake.sends.get(SOURCES.lines)).toBe(lines);
  });

  test('standing still as lines blend, sends the map and the minimap nothing: the blend stands still', () => {
    const { frames, fake, minimap, now } = drawingStepOf('identity', '1989-06-01');
    frames.draw(now + 16, null);
    const sent = sendsOf(fake);
    const networks = minimap.networks.length;
    for (let frame = 2; frame <= 30; frame++) frames.draw(now + frame * 16, null);
    expect(sendsOf(fake)).toEqual(sent);
    expect(minimap.networks).toHaveLength(networks);
  });

  test('holding lines blended whole sends the map nothing more', () => {
    const { frames, fake, playback, now } = drawingStepOf('identity', '1989-06-01');
    for (let tick = 0; tick < 500 && playback.position.phase !== 'hold'; tick++) playOn(playback, 1 / 60);
    frames.draw(now + 16, null);
    const lines = fake.sends.get(SOURCES.lines);
    for (let frame = 2; frame <= 10; frame++) {
      playOn(playback, 1 / 60);
      frames.draw(now + frame * 16, null);
    }
    expect(playback.position.phase).toBe('hold');
    expect(fake.sends.get(SOURCES.lines)).toBe(lines);
  });

  test('standing still in a change, leaves it drawn as it stands and works nothing out for it, until the network under it is built again', () => {
    const { frames, playback, stations, now } = drawingStepOf('open', '1905-01-01');
    const drawn = vi.spyOn(playback.position.animation!, 'draw');
    const looked = vi.spyOn(stations, 'update');
    for (let frame = 1; frame <= 10; frame++) frames.draw(now + frame * 16, null);
    expect(drawn).not.toHaveBeenCalled();
    expect(looked).not.toHaveBeenCalled();
    // The theme or the words changed: the step drawn again on the network built again, its stations with it.
    frames.redraw();
    frames.draw(now + 11 * 16, null);
    expect(drawn).toHaveBeenCalledOnce();
    expect(looked).toHaveBeenCalledOnce();
  });

  test("gives the minimap its turn on every frame, by the frame's own clock", () => {
    const { frames, minimap } = framesOn('1935-01-01');
    frames.draw(100, null);
    frames.draw(116, null);
    expect(minimap.flushes).toEqual([100, 116]);
  });

  test("blends a line's colour on every frame while its identity changes", () => {
    const { frames, fake, playback } = framesOn('1989-06-01');
    const identity = playback.facts.changes().find(change => change.kind === 'identity')!;
    standAt(playback, playback.facts.playheads.before(identity.index));
    frames.draw(0, null);
    playOn(playback, 1 / 60);
    // Past the camera's move, into the drawing.
    for (let tick = 0; tick < 90; tick++) playOn(playback, 1 / 60);
    expect(frames.renderState().base.blend).not.toBeNull();
    const before = fake.sends.get(SOURCES.lines) ?? 0;
    for (let frame = 1; frame <= 3; frame++) {
      playOn(playback, 1 / 60);
      frames.draw(frame * 16, null);
    }
    expect(fake.sends.get(SOURCES.lines)).toBe(before + 3);
  });
});
