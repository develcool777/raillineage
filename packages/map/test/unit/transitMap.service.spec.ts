import { NetworkFacts } from '@raillineage/engine/facts.service';
import { TINY_WITH_HOLE } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import type { LineId, Network } from '@raillineage/parser/network.types';
import { asCity, lineId, planId, stationId } from '@raillineage/parser/testing/ids';
import { toTimestamp } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { GPUInitializationError, type LayerSpecification, type StyleSpecification } from 'maplibre-gl';
import { describe, expect, test, vi } from 'vitest';
import { BASEMAP_BUILDINGS } from '../../src/layers/buildings.constants';
import { LAYERS, SOURCES, UNFOCUSED_OPACITY } from '../../src/layers/ids.constants';
import type { LineFeature } from '../../src/layers/snapshot.types';
import { DEFAULT_BASEMAP_CREDITS, OPENSTREETMAP_CREDIT, PALETTES } from '../../src/layers/theme.constants';
import { MINIMAP_SOURCES, MINIMAP_UPDATE_MS, MINIMAP_VIEWPORT_CLASS, MINIMAP_VIEWPORT_COLOR } from '../../src/minimap/minimap.constants';
import { COVERAGE_FADE_SECONDS } from '../../src/overlay/overlay.constants';
import { NO_COVER, VIEW_3D_PITCH, VIEW_TILT_MS } from '../../src/planning/camera.constants';
import { Film } from '../../src/planning/film.service';
import type { FilmShot, ShotSeen } from '../../src/planning/film.types';
import { fitOf } from '../../src/planning/mercator.utils';
import { DEFAULT_MAP_PROPS } from '../../src/transitMap.constants';
import { MapUnavailableError, TransitMap } from '../../src/transitMap.service';
import type { MapProps, MapPropsUpdate, MapView, PlayTime, TransitMapListeners, TransitMapOptions, ViewMode } from '../../src/transitMap.types';
import { fakeMap } from '../support/factories/fakeMap.utils';
import { PLAIN_TEXT } from '../support/text.constants';

/**
 * The tiny network's map on a stand-in, with frames stepped by hand, and every event it delivers; and
 * a stand-in for the app's clock, which gives the map its time: where it stands, whether it plays, at 1×.
 *
 * @param setup - Its props and the rest of it: none of each without.
 * @param setup.props - Its props at first.
 * @param setup.on - Its listeners, besides the one recording every event.
 * @param setup.style - The basemap's layers.
 * @param setup.minimapContainer - Where to draw a minimap, on a stand-in of its own.
 * @param setup.options - Its other options: where it opens, its credits.
 * @returns The map, the stand-ins, what each was made with, a frame stepper and one that frames until it is settled, the events delivered, in order, its network, where its playheads are, and the clock: where it stands, what moves it, and where that is on the map's schedule.
 */
const mapOf = ({
  props = {},
  on = {},
  style = [],
  minimapContainer,
  options = {},
}: {
  props?: MapPropsUpdate;
  on?: TransitMapListeners;
  style?: LayerSpecification[];
  minimapContainer?: HTMLElement;
  options?: Partial<TransitMapOptions>;
} = {}) => {
  const fake = fakeMap(style);
  const mini = fakeMap();
  const made: Parameters<NonNullable<TransitMapOptions['createMap']>>[0][] = [];
  const pending: ((now: number) => void)[] = [];
  const events: { name: string; payload: unknown }[] = [];
  const recordAll = Object.fromEntries(
    ['status', 'stationClick', 'selectionGone', 'overlay', 'view'].map(name => [
      name,
      (payload: unknown) => {
        events.push({ name, payload });
        (on as Record<string, ((payload: unknown) => void) | undefined>)[name]?.(payload);
      },
    ]),
  );
  const facts = props.facts ?? NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const clock: { time: PlayTime; playing: boolean } = { time: props.time ?? facts.playheads.rest(), playing: false };
  const map = new TransitMap({
    container: {} as HTMLElement,
    props: { ...props, facts, time: clock.time, text: props.text ?? PLAIN_TEXT },
    on: recordAll,
    ...options,
    ...(minimapContainer && { minimapContainer }),
    createMap: mapOptions => {
      made.push(mapOptions);
      return minimapContainer && mapOptions.container === minimapContainer ? mini.map : fake.map;
    },
    scheduler: {
      // The frame's id: where it waits.
      request: frame => {
        pending.push(frame);
        return pending.length;
      },
      cancel: () => (pending.length = 0),
    },
  });
  let now = 0;
  // The clock's time given to the map: a playhead, a jump; seconds, played on or skipped to.
  const stand = (time: PlayTime) => {
    clock.time = time;
    map.update({ time });
  };
  // Where the clock has the play, seconds into the map's schedule.
  const secondsNow = () => map.schedule.timeOf(clock.time);
  // A frame: the clock on by it while it plays, each change's camera planned as it gets there (`Schedule.reach`); then the map's own.
  const frame = () => {
    now += 16;
    if (clock.playing) stand(map.schedule.reach(secondsNow(), secondsNow() + 0.016));
    pending.shift()?.(now);
  };
  // On to where the next change draws, or a change's end, as the clock skips (`Schedule.skipFrom`).
  const skip = () => {
    const to = map.schedule.skipFrom(secondsNow());
    if (to !== null) stand(to);
  };
  // The map seen another way: seconds given where the same place is on the schedule seen so (`Schedule.timeAt`), a playhead as it is.
  const see = (viewMode: ViewMode) => {
    const { schedule } = map;
    if (typeof clock.time === 'number') clock.time = schedule.seen(viewMode).timeAt(schedule.pointAt(clock.time));
    map.update({ viewMode, time: clock.time });
  };
  // Where the clock has the play on the map's schedule: in the history, and the change playing.
  const playheadNow = () => map.schedule.playheadAt(secondsNow());
  const stepNow = () => map.schedule.pointAt(secondsNow()).step;
  const ready = () => {
    fake.fire('style.load');
    frame();
  };
  // Frames until what the camera looks at is drawn and nothing moves on its own: a move of the camera's own over.
  const settle = () => {
    for (let count = 0; count < 1000 && !map.settled; count++) frame();
  };
  const named = (name: string) => events.filter(event => event.name === name).map(event => event.payload);
  return {
    map,
    fake,
    mini,
    made,
    frame,
    settle,
    ready,
    events,
    named,
    pending,
    facts,
    playheads: facts.playheads,
    clock,
    stand,
    skip,
    see,
    playheadNow,
    stepNow,
  };
};

/**
 * The tiny network with its plan built on it, and the time a page gives with it, the plan built: another network for the map.
 *
 * @returns Its props.
 */
const withPlan = () => {
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { plan: planId('extension'), today: toTimestamp('2026-01-01') });
  return { facts, time: facts.playheads.end() };
};

/**
 * Where the camera frames a network whole on the stand-in's frame, in the room the map keeps unless
 * told, facing a way: where `fitNetwork` takes it.
 *
 * @param facts - The network.
 * @param bearing - The way the camera faces.
 * @returns Its centre and zoom.
 */
const wholeOf = (facts: NetworkFacts, bearing = 0): MapView =>
  required(
    fitOf(required(facts.extent ?? undefined, 'its extent'), { width: 1000, height: 600, cover: NO_COVER }, DEFAULT_MAP_PROPS.padding, Infinity, bearing) ??
      undefined,
    'room for it',
  );

/**
 * A film of the tiny network in three shots, on a basemap with buildings: coming down to a station, its
 * history played, and the network framed flat with its coverage coming in.
 *
 * @returns The basemap's layers, the film, and times through it: coming down to the station, mid-turn into 3D, two changes drawing, the network framed flat, coverage coming in, and in.
 */
const threeShots = () => {
  const style: LayerSpecification[] = [
    { id: 'building', type: 'fill', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer, paint: {} },
  ];
  const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
  const seen: ShotSeen = { viewMode: '3d', camera: 'follow', drift: true, padding: DEFAULT_MAP_PROPS.padding };
  const shots: FilmShot[] = [
    { facts, shows: { holds: facts.playheads.start(), seconds: 2, move: { closesUp: stationId('c'), ms: 1000 } }, seen, overlay: null },
    { facts, shows: { plays: facts.playheads.start(), speed: 8 }, seen, overlay: null },
    {
      facts,
      shows: { holds: facts.playheads.end(), seconds: 6, move: { frames: 'network', ms: 2000 } },
      seen: { ...seen, viewMode: '2d' },
      overlay: { kind: 'coverage', metres: 800 },
    },
  ];
  const film = new Film(shots, { width: 1000, height: 600 });
  const [first, second] = film.steps.map(step => step.drawStart + 0.1);
  const times = [0.4, 1.5, required(first, 'a change'), required(second, 'another'), film.startOf(2) + 0.3, film.startOf(2) + 4];
  return { style, film, times };
};

describe('TransitMap', () => {
  describe('lines in focus', () => {
    /** The tiny network, with `green` drawn until 2000 as a line with no track of its own. */
    const networkWithAlias = (): Network => {
      const network = tinyNetwork();
      const green = lineId('green');
      const umbrella = lineId('umbrella');
      network.lines[umbrella] = { name: 'Umbrella', network: required(network.lines[green], 'green').network, mode: 'metro', color: '#123456', pseudo: true };
      network.lines[green] = {
        ...required(network.lines[green], 'green'),
        aliases: [{ until: '2000-01-01', as: umbrella, text: 'Green becomes its own line' }],
      };
      return network;
    };
    /**
     * The map on that network in 1985, while green is drawn as the other.
     *
     * @param focusedLines - The lines in focus.
     * @returns The map, what it is drawn on, and how it moves.
     */
    const focusedThen = (focusedLines: LineId[]) => {
      const opened = mapOf({ props: { facts: NetworkFacts.create(asCity(networkWithAlias()), { today: toTimestamp('2026-01-01') }), focusedLines } });
      opened.ready();
      opened.stand(opened.playheads.on(toTimestamp('1985-01-01')));
      opened.frame();
      return opened;
    };
    /**
     * What the lines' layer shows of a map brought forward.
     *
     * @param lines - The ids brought forward.
     * @returns The opacity it is set to.
     */
    const focusOn = (...lines: string[]) => ['case', ['in', ['get', 'line'], ['literal', lines]], 1, UNFOCUSED_OPACITY];
    /** The lines drawn on a map, by what their features say. */
    const linesDrawn = (fake: ReturnType<typeof fakeMap>) => fake.featuresIn<LineFeature>(SOURCES.lines).map(feature => feature.properties.line);

    test('matches what is drawn: the line a panel names, drawn for the line under it', () => {
      const { fake } = focusedThen([lineId('umbrella')]);
      expect(linesDrawn(fake)).toContain('umbrella');
      expect(linesDrawn(fake)).not.toContain('green');
      expect(fake.layers.get(LAYERS.lines)?.paint['line-opacity']).toEqual(focusOn('umbrella'));
    });

    test('takes a line by its own id too, while it is drawn as another', () => {
      const { fake } = focusedThen([lineId('green')]);
      expect(fake.layers.get(LAYERS.lines)?.paint['line-opacity']).toEqual(focusOn('umbrella'));
    });

    test('says two lines drawn as one once', () => {
      const { fake } = focusedThen([lineId('green'), lineId('umbrella')]);
      expect(fake.layers.get(LAYERS.lines)?.paint['line-opacity']).toEqual(focusOn('umbrella'));
    });

    test('follows the moment: a line comes forward as itself once it has parted', () => {
      const { fake, frame, playheads, stand } = focusedThen([lineId('green')]);
      stand(playheads.on(toTimestamp('2005-01-01')));
      frame();
      expect(linesDrawn(fake)).toContain('green');
      expect(fake.layers.get(LAYERS.lines)?.paint['line-opacity']).toEqual(focusOn('green'));
    });

    test('runs the trains of what is drawn: a line brought forward runs its trains as the line it is drawn as', () => {
      const { map, fake, frame } = focusedThen([lineId('green')]);
      map.update({ trains: true });
      frame();
      fake.paint();
      expect(fake.webgl.uploads.length).toBeGreaterThan(0);
    });
  });

  test("credits on the map its tiles and OpenStreetMap, as their licences ask, not the network's other sources", () => {
    const { map } = mapOf();
    expect(map.credits).toEqual([...DEFAULT_BASEMAP_CREDITS, OPENSTREETMAP_CREDIT]);
  });

  test('says a browser that cannot draw a map in its own words, and lets any other failure through as it is', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
    const failing = (error: Error) => () =>
      new TransitMap({
        container: {} as HTMLElement,
        props: { facts, time: facts.playheads.today(), text: PLAIN_TEXT },
        createMap: () => {
          throw error;
        },
      });
    const noWebGl = new GPUInitializationError({}, null);
    const other = new Error('A style that does not parse');

    expect(failing(noWebGl)).toThrow(expect.objectContaining({ name: MapUnavailableError.name, cause: noWebGl }));
    expect(failing(other)).toThrow(other);
  });

  test("places a frame's labels as it is drawn: a name changed, or moved from a step's label to its own, shows in that frame, never at MapLibre's next placement", () => {
    const { made } = mapOf();
    expect(made[0]?.fadeDuration).toBe(0);
  });

  test("has MapLibre ease nothing on a clock of its own, the minimap's neither: a paint value set is the one drawn", () => {
    const { made } = mapOf({ minimapContainer: document.createElement('div') });
    const style: StyleSpecification = { version: 8, sources: {}, layers: [] };
    expect(made.map(options => options.transformStyle?.(undefined, style).transition)).toEqual([
      { duration: 0, delay: 0 },
      { duration: 0, delay: 0 },
    ]);
  });

  test('keeps props given before it is ready, and draws them all once its style loads', () => {
    const { map, fake, ready, settle } = mapOf({ props: { stationLabels: false } });
    map.update({ selectedStation: stationId('b'), viewMode: '3d' });
    expect(map.status).toBe('loading');
    expect(fake.view.pitch).toBe(0);
    ready();
    expect(map.status).toBe('ready');
    expect(fake.layers.get(LAYERS.labels)?.layout.visibility).toBe('none');
    expect(fake.featuresIn(SOURCES.selection)).toHaveLength(1);
    // The camera comes to the station, tilting into 3D on the way.
    settle();
    expect([fake.view.center, fake.view.pitch]).toEqual([[0.0144, 51.5], VIEW_3D_PITCH]);
  });

  test('draws planned track bold as its prop says, from the start and as it changes', () => {
    const { map, fake, ready } = mapOf({ props: { boldPlans: true } });
    ready();
    expect(fake.layers.get(LAYERS.planned)?.paint['line-opacity']).toBe(1);
    map.update({ boldPlans: false });
    expect(fake.layers.get(LAYERS.planned)?.paint['line-opacity']).toBeCloseTo(0.85);
  });

  test("names each station as its text says, the others under it, a reach's too, as the text changes", () => {
    const { map, fake, frame, ready, playheads, stand } = mapOf({ props: { overlay: { kind: 'reach', from: stationId('d') } } });
    ready();
    // D, named in Ukrainian too, open.
    stand(playheads.on(toTimestamp('1930-01-01')));
    frame();
    const named = () => [
      fake.featuresIn(SOURCES.stations).find(station => station.properties.id === 'd')?.properties,
      fake.featuresIn(SOURCES.reachStops).find(stop => stop.properties.origin === true)?.properties,
    ];
    expect(named()).toEqual([expect.objectContaining({ name: 'D', others: 'Д' }), expect.objectContaining({ label: 'D', others: 'Д' })]);
    // A text that names a station by its other names, its English one after them.
    map.update({ text: { ...PLAIN_TEXT, names: ({ name, otherNames }) => ({ name: otherNames.join(' / '), otherNames: [name] }) } });
    frame();
    expect(named()).toEqual([expect.objectContaining({ name: 'Д', others: 'D' }), expect.objectContaining({ label: 'Д', others: 'D' })]);
  });

  test("leaves the city's streets unnamed from the start, as it is set, and a theme does not name them again", () => {
    const style = [{ id: 'street-names', type: 'symbol', source: 'tiles', 'source-layer': 'transportation_name' }] as LayerSpecification[];
    const { map, fake, ready } = mapOf({ props: { streetLabels: false }, style });
    ready();
    expect(fake.layers.get('street-names')?.layout.visibility).toBe('none');
    map.update({ theme: 'light' });
    expect(fake.layers.get('street-names')?.layout.visibility).toBe('none');
    map.update({ streetLabels: true });
    expect(fake.layers.get('street-names')?.layout.visibility).toBe('visible');
  });

  test("shows the city's land and water alone from the start on a bare basemap, a theme and its street names keeping it bare, and all of it once full", () => {
    const style = [
      { id: 'street-names', type: 'symbol', source: 'tiles', 'source-layer': 'transportation_name' },
      { id: 'roads', type: 'line', source: 'tiles', 'source-layer': 'transportation' },
      { id: 'water', type: 'fill', source: 'tiles', 'source-layer': 'water' },
    ] as LayerSpecification[];
    const { map, fake, ready } = mapOf({ props: { basemap: 'bare' }, style });
    ready();
    const visibility = () => ['street-names', 'roads', 'water'].map(id => fake.layers.get(id)?.layout.visibility);
    expect(visibility()).toEqual(['none', 'none', undefined]);
    map.update({ theme: 'light' });
    map.update({ streetLabels: false });
    map.update({ streetLabels: true });
    expect(visibility()).toEqual(['none', 'none', undefined]);
    map.update({ basemap: 'full' });
    expect(visibility()).toEqual(['visible', 'visible', undefined]);
  });

  test('keeps the default of a prop it is made with as undefined, as an update does', () => {
    const style = [{ id: 'street-names', type: 'symbol', source: 'tiles', 'source-layer': 'transportation_name' }] as LayerSpecification[];
    const { fake, ready } = mapOf({ props: { streetLabels: undefined }, style });
    ready();
    expect(fake.layers.get('street-names')?.layout.visibility).toBe('visible');
  });

  test('flies to a station selected from the start, and no later prop moves the camera off it', () => {
    const { fake, ready, settle } = mapOf({ props: { selectedStation: stationId('c'), cover: { top: 0, right: 0, bottom: 0, left: 340 } } });
    ready();
    settle();
    expect(fake.view.center).toEqual([2 * 0.0144, 51.5]);
  });

  test('says nothing inside a call: what happens is delivered at the end of the frame, to listeners given at the start', () => {
    const { map, fake, frame, events, playheads } = mapOf({ props: { overlay: { kind: 'reach', from: stationId('b') } } });
    fake.fire('style.load');
    map.update({ time: playheads.after(1, 0.5) });
    expect(events).toEqual([]);
    frame();
    expect(events.map(event => event.name)).toEqual(expect.arrayContaining(['status', 'overlay']));
  });

  test('a listener may call the map: it runs after the call it heard of is done', () => {
    const calls: string[] = [];
    const { map, ready } = mapOf({
      on: {
        status: () => {
          calls.push(`status while ${map.status}`);
        },
      },
    });
    ready();
    expect(calls).toEqual(['status while ready']);
  });

  test('acts on what changed, and on nothing for the same props again', () => {
    const { map, fake, ready } = mapOf();
    ready();
    map.update({ viewMode: '3d' });
    const moves = fake.moves.length;
    const sends = JSON.stringify([...fake.sends]);
    map.update({ viewMode: '3d', stationLabels: true, theme: 'dark' });
    expect(fake.moves).toHaveLength(moves);
    expect(JSON.stringify([...fake.sends])).toBe(sends);
  });

  test("draws another network on the same map at the time given with it: the camera where it was, a plan's track built", () => {
    const { map, fake, frame, ready, playheads, stand } = mapOf();
    ready();
    stand(playheads.on(toTimestamp('1905-01-01')));
    frame();
    const moves = fake.moves.length;
    map.update(withPlan());
    frame();
    expect(fake.moves).toHaveLength(moves);
    expect(fake.featuresIn(SOURCES.planned).length).toBeGreaterThan(0);
  });

  test('stands on another network at the time given with it, in one update, whatever order it is given in', () => {
    const { map, fake, frame, ready } = mapOf();
    ready();
    const { facts: planned } = withPlan();
    map.update({ time: planned.playheads.on(toTimestamp('1905-01-01')), facts: planned });
    frame();
    expect(fake.featuresIn(SOURCES.planned)).toHaveLength(0);
    expect(fake.featuresIn(SOURCES.stations).map(station => station.properties.id)).not.toContain('d');
  });

  test('opens at the time it is given: a change drawn in part as far as it is through, or a plan built', () => {
    const facts = NetworkFacts.create(asCity(tinyNetwork()), { today: toTimestamp('2026-01-01') });
    const halfway = mapOf({ props: { facts, time: facts.playheads.after(1, 0.5) } });
    halfway.ready();
    halfway.frame();
    expect(halfway.fake.featuresIn(SOURCES.growing).length).toBeGreaterThan(0);
    const built = mapOf({ props: withPlan() });
    built.ready();
    expect(built.fake.featuresIn(SOURCES.planned).length).toBeGreaterThan(0);
  });

  test('takes up a network given before it is ready at the time given last: its plan built, or a day before it', () => {
    const { map, fake, ready } = mapOf();
    const planned = withPlan();
    map.update(planned);
    expect(map.status).toBe('loading');
    ready();
    expect(fake.featuresIn(SOURCES.planned).length).toBeGreaterThan(0);

    const dated = mapOf();
    dated.map.update(planned);
    dated.map.update({ time: planned.facts.playheads.on(toTimestamp('1935-01-01')) });
    dated.ready();
    expect(dated.fake.featuresIn(SOURCES.planned)).toHaveLength(0);
  });

  test('leaves the camera where it is as another network comes with an overlay open, the same overlay worked out on it', () => {
    const overlays: MapProps['overlay'][] = [
      { kind: 'route', from: stationId('a'), to: stationId('c'), option: 0 },
      { kind: 'reach', from: stationId('b') },
      { kind: 'coverage', metres: 800 },
    ];
    const planned = withPlan();
    for (const overlay of overlays) {
      const { map, fake, frame, settle, ready, named } = mapOf({ props: { overlay, boundary: TINY_WITH_HOLE } });
      ready();
      settle();
      const framed = { center: fake.view.center, zoom: fake.view.zoom };
      expect(framed).not.toEqual({ center: [0, 51.5], zoom: 10 });
      const reports = named('overlay').length;
      map.update(planned);
      frame();
      settle();
      expect({ center: fake.view.center, zoom: fake.view.zoom }).toEqual(framed);
      expect(named('overlay').length).toBeGreaterThan(reports);
      // Held across the network: a new subject on the new network frames as ever.
      map.update({ overlay: { kind: 'reach', from: stationId('a') } });
      settle();
      expect({ center: fake.view.center, zoom: fake.view.zoom }).not.toEqual(framed);
    }
  });

  test('takes trains off the map as another network comes with them turned off, in one update', () => {
    const { map, fake, frame, ready } = mapOf({ props: { trains: true } });
    ready();
    frame();
    fake.paint();
    expect(fake.webgl.draws.length).toBeGreaterThan(0);
    map.update({ ...withPlan(), trains: false });
    frame();
    fake.webgl.draws.length = 0;
    fake.paint();
    expect(fake.webgl.draws).toEqual([]);
  });

  test('takes a change off the minimap as another network comes, however it was left drawn', () => {
    const { map, mini, frame, ready, playheads, stand } = mapOf({ minimapContainer: document.createElement('div') });
    ready();
    mini.fire('style.load');
    stand(playheads.after(1, 0.8));
    frame();
    frame();
    frame();
    expect(mini.featuresIn(MINIMAP_SOURCES.active).length).toBeGreaterThan(0);
    map.update(withPlan());
    frame();
    frame();
    frame();
    expect(mini.featuresIn(MINIMAP_SOURCES.active)).toEqual([]);
  });

  test('sends lines blending to the minimap no oftener than it takes them, by the clock of the frames', () => {
    const { fake, mini, frame, ready, facts, clock, stand } = mapOf({ minimapContainer: document.createElement('div') });
    ready();
    mini.fire('style.load');
    const identity = facts.changes().find(change => change.kind === 'identity')!;
    stand(facts.playheads.after(identity.index, 0.05));
    clock.playing = true;
    frame();
    const [lines, inset] = [fake.sends.get(SOURCES.lines) ?? 0, mini.sends.get(MINIMAP_SOURCES.lines) ?? 0];
    const frames = 30;
    for (let tick = 0; tick < frames; tick++) frame();
    expect((fake.sends.get(SOURCES.lines) ?? 0) - lines).toBe(frames);
    const sent = (mini.sends.get(MINIMAP_SOURCES.lines) ?? 0) - inset;
    expect(sent).toBeGreaterThan(0);
    expect(sent).toBeLessThanOrEqual(Math.ceil((frames * 16) / MINIMAP_UPDATE_MS));
  });

  test('is settled once what the camera looks at is drawn and nothing moves on its own', () => {
    const { map, fake, frame, ready, playheads, clock, stand, stepNow } = mapOf();
    expect(map.settled).toBe(false);
    ready();
    frame();
    expect(map.settled).toBe(true);
    for (const [setting, unsettled] of [
      ['tilesLoaded', false],
      ['loaded', false],
      ['moving', true],
    ] as const) {
      Object.assign(fake.view, { [setting]: unsettled });
      expect(map.settled).toBe(false);
      Object.assign(fake.view, { [setting]: !unsettled });
      expect(map.settled).toBe(true);
    }
    // A history moves as its time does, nothing of it on its own: the clock paused as a change rings its new station, it is settled.
    stand(playheads.before(1));
    clock.playing = true;
    for (let tick = 0; tick < 1000 && stepNow()?.phase !== 'hold'; tick++) frame();
    clock.playing = false;
    frame();
    expect(map.settled).toBe(true);
    map.destroy();
    expect(map.settled).toBe(false);
  });

  test("is not settled while what moves on the frames' clock moves, the camera still: the buildings rising into 3D, coverage coming in", () => {
    const style: LayerSpecification[] = [
      { id: 'building', type: 'fill', source: BASEMAP_BUILDINGS.source, 'source-layer': BASEMAP_BUILDINGS.sourceLayer, paint: {} },
    ];
    const { map, fake, frame, ready, settle } = mapOf({ style });
    ready();
    settle();
    /** A hand on the map for a frame, then let go: the camera's own move goes with it. */
    const handHolds = () => {
      Object.assign(fake.view, { moving: true });
      frame();
      Object.assign(fake.view, { moving: false });
    };
    /**
     * Frames until it is settled.
     *
     * @returns How long they took, ms.
     */
    const settling = () => {
      let frames = 0;
      for (; frames < 1000 && !map.settled; frames++) frame();
      return frames * 16;
    };
    map.update({ viewMode: '3d' });
    frame();
    handHolds();
    expect(map.settled).toBe(false);
    expect(settling()).toBeGreaterThan(VIEW_TILT_MS / 2);
    map.update({ overlay: { kind: 'coverage', metres: 800 }, boundary: TINY_WITH_HOLE });
    frame();
    handHolds();
    expect(map.settled).toBe(false);
    expect(settling()).toBeGreaterThan((COVERAGE_FADE_SECONDS * 1000) / 2);
  });

  test('is drawn once all it was given is painted and its own tiles are in, moving or pulsing, the minimap with it: what a held frame can wait for', () => {
    const { map, fake, mini, frame, ready } = mapOf({ minimapContainer: document.createElement('div') });
    expect(map.drawn).toBe(false);
    ready();
    mini.fire('style.load');
    frame();
    expect(map.drawn).toBe(true);
    Object.assign(fake.view, { moving: true });
    expect([map.drawn, map.settled]).toEqual([true, false]);
    Object.assign(fake.view, { moving: false });
    for (const part of [fake, mini])
      // A change MapLibre is yet to paint (the time the clock moved to, stood at), or tiles still coming: not drawn.
      for (const setting of ['tilesLoaded', 'loaded']) {
        Object.assign(part.view, { [setting]: false });
        expect(map.drawn).toBe(false);
        Object.assign(part.view, { [setting]: true });
      }
    expect(map.drawn).toBe(true);
    map.destroy();
    expect(map.drawn).toBe(false);
  });

  test("hides the ring of a station the moment took off the map, says so, and rings it again when it is back: the prop is the app's", () => {
    const { fake, frame, ready, named, playheads, stand } = mapOf({ props: { selectedStation: stationId('c') } });
    ready();
    expect(fake.featuresIn(SOURCES.selection)).toHaveLength(1);
    stand(playheads.on(toTimestamp('1905-01-01')));
    frame();
    expect(named('selectionGone')).toEqual(['c']);
    expect(fake.featuresIn(SOURCES.selection)).toHaveLength(0);
    stand(playheads.today());
    frame();
    expect(fake.featuresIn(SOURCES.selection)).toHaveLength(1);
    expect(named('selectionGone')).toEqual(['c']);
  });

  test("gives the schedule its props play, the app's clock's to play the map through: their network's, seen as they see it", () => {
    const { map, ready, see } = mapOf();
    ready();
    const flat = map.schedule;
    see('3d');
    expect([flat.view, map.schedule.view]).toEqual(['2d', '3d']);
    map.update(withPlan());
    expect(map.schedule.length).toBeGreaterThan(flat.length);
  });

  test('turned into 3D while a change plays, goes on drawing it as now seen, from as far as it had got: the time given where the same place is on its schedule seen so', () => {
    const { map, fake, frame, ready, playheads, clock, stand, see, playheadNow } = mapOf();
    ready();
    stand(playheads.after(1, 0.4));
    clock.playing = true;
    frame();
    const before = playheadNow();
    see('3d');
    frame();
    const after = playheadNow();
    // The same change, drawn on from where it was, at 3D's slower pace: a frame on, a little further.
    expect(map.schedule.view).toBe('3d');
    expect(after.cursor).toBe(before.cursor);
    expect(after.progress).toBeGreaterThanOrEqual(before.progress);
    expect(after.progress - before.progress).toBeLessThan(0.05);
    expect(fake.featuresIn(SOURCES.growing).length).toBeGreaterThan(0);
  });

  test("leaves the camera where it is as the time jumps, a playhead given, until the next change takes it; seconds, the clock playing on, keep it on its plan's move", () => {
    const { fake, frame, ready, playheads, clock, stand, stepNow } = mapOf();
    ready();
    stand(playheads.before(1));
    clock.playing = true;
    for (let tick = 0; tick < 10; tick++) frame();
    // On its way to change 1, a frame on: the camera moved again.
    const moving = fake.moves.length;
    frame();
    expect(fake.moves.length).toBeGreaterThan(moving);
    // Jumped into change 1, it plays on from there to its end with the camera where it is, until change 2 takes it.
    stand(playheads.after(1, 0.5));
    const jumped = fake.moves.length;
    for (let tick = 0; tick < 2000 && stepNow()?.index === 1; tick++) frame();
    expect(fake.moves).toHaveLength(jumped);
    for (let tick = 0; tick < 2000 && stepNow()?.index !== 2; tick++) frame();
    frame();
    expect(fake.moves.length).toBeGreaterThan(jumped);
  });

  test('works the overlay out again as the date moves on, and reports it', () => {
    const { frame, ready, named, playheads, stand } = mapOf({ props: { overlay: { kind: 'route', from: stationId('a'), to: stationId('c'), option: 0 } } });
    ready();
    stand(playheads.on(toTimestamp('1905-01-01')));
    frame();
    const results = named('overlay') as { kind: string; routes: unknown[]; shown: number | null }[];
    expect(results.at(0)).toMatchObject({ kind: 'route', shown: 0 });
    expect(results.at(0)?.routes.length).toBeGreaterThan(0);
    expect(results.at(-1)).toEqual({ kind: 'route', routes: [], shown: null });
  });

  test('draws the way between two stations asked for, or the last there is on the date, and says which', () => {
    const { frame, ready, named, fake, facts } = mapOf({ props: { overlay: { kind: 'route', from: stationId('a'), to: stationId('c'), option: 9 } } });
    ready();
    frame();
    const ways = facts.asOf(facts.playheads.today()).routes(stationId('a'), stationId('c'));
    expect(ways.length).toBeGreaterThan(0);
    expect(named('overlay').at(-1)).toEqual({ kind: 'route', routes: ways, shown: ways.length - 1 });
    expect(fake.featuresIn(SOURCES.route).length).toBeGreaterThan(0);
  });

  test("says whether the tiles in view are loaded, what an app's clock may hold a change for: none before it is ready, or once it is gone", () => {
    const { map, fake, ready } = mapOf();
    expect(map.tilesLoaded).toBe(false);
    ready();
    expect(map.tilesLoaded).toBe(true);
    fake.view.tilesLoaded = false;
    expect(map.tilesLoaded).toBe(false);
    fake.view.tilesLoaded = true;
    map.destroy();
    expect(map.tilesLoaded).toBe(false);
  });

  test('draws back from close by to the whole network, tilted in 3D, facing the way it faces', () => {
    const { map, fake, settle, ready, facts } = mapOf({ props: { viewMode: '3d' } });
    ready();
    settle();
    const { bearing } = fake.view;
    map.jumpTo({ center: [2 * 0.0144, 51.5], zoom: 15.5 });
    map.fitNetwork(4000);
    settle();
    const whole = wholeOf(facts, bearing);
    expect([fake.view.center, fake.view.zoom, fake.view.pitch, fake.view.bearing]).toEqual([whole.center, whole.zoom, VIEW_3D_PITCH, bearing]);
  });

  test("draws a film's frame at the time it is given as the film has it there, however it got there, a frame at a time or a jump back: its camera, its buildings, its play and coverage", () => {
    const { style, film, times } = threeShots();
    // A map drawing the film, a frame at each time it is given: what it drew then.
    const filming = () => {
      const { map, fake, frame, ready } = mapOf({ style, props: { ...film.propsAt(0), boundary: TINY_WITH_HOLE } });
      ready();
      return (seconds: number) => {
        map.update(film.propsAt(seconds));
        frame();
        const { center, zoom, bearing, pitch } = fake.view;
        const heat = required(fake.layers.get(LAYERS.coverageHeat), 'the coverage');
        return {
          pose: { center, zoom, bearing, pitch },
          buildings: fake.layers.get(LAYERS.buildings)?.paint['fill-extrusion-opacity'],
          // As strongly as MapLibre draws it: none hidden, and 1 for no opacity set.
          coverage: heat.layout.visibility === 'visible' ? (heat.paint['raster-opacity'] ?? 1) : 0,
          stations: fake.featuresIn(SOURCES.stations),
          growing: fake.featuresIn(SOURCES.growing),
        };
      };
    };
    const played = filming();
    const frames = new Map<number, ReturnType<typeof played>>();
    const steps = [...Array.from({ length: Math.floor(film.length * 30) }, (_, frame) => frame / 30), ...times].toSorted((earlier, later) => earlier - later);
    for (const seconds of steps) {
      const drawn = played(seconds);
      if (times.includes(seconds)) frames.set(seconds, drawn);
    }
    const jumped = filming();
    jumped(film.length);
    for (const seconds of times.toReversed()) {
      const drawn = jumped(seconds);
      expect(drawn).toEqual(frames.get(seconds));
      expect(drawn.pose).toEqual(film.poseAt(seconds));
    }
    // Up as the close-up tilts, down again as the network is framed flat; coverage in only there.
    const [closing, , early, late, framing, framed] = times.map(seconds => required(frames.get(seconds), `the frame at ${seconds}`));
    expect([closing?.buildings, closing?.coverage]).toEqual([expect.any(Number), 0]);
    expect(Math.min(early?.growing.length ?? 0, late?.growing.length ?? 0)).toBeGreaterThan(0);
    expect(framing?.coverage).toBeLessThan(framed?.coverage as number);
    expect(framed?.buildings).toBe(0);
  });

  test("asks MapLibre for nothing at a film's frame drawn again at its time, as a recorder holding it draws it, the minimap neither: MapLibre takes any value set as a change to paint, and the map is drawn only once it has painted them", () => {
    const { style, film, times } = threeShots();
    const { map, fake, mini, frame, ready } = mapOf({
      style,
      props: { ...film.propsAt(0), boundary: TINY_WITH_HOLE },
      minimapContainer: document.createElement('div'),
    });
    ready();
    mini.fire('style.load');
    const setters = [fake, mini].flatMap(part =>
      (['setPaintProperty', 'setLayoutProperty', 'setFilter', 'setFeatureState', 'setLight'] as const).map(setter => vi.spyOn(part.map, setter)),
    );
    const asked = () => ({
      set: setters.map(setter => setter.mock.calls.length),
      sent: [fake, mini].map(part => Object.fromEntries(part.sends)),
      moved: [fake, mini].map(part => part.moves.length),
    });
    for (const seconds of times) {
      map.update(film.propsAt(seconds));
      frame();
      const drawn = asked();
      map.update(film.propsAt(seconds));
      frame();
      expect(asked()).toEqual(drawn);
    }
    // Its coverage hidden, then shown: the first frame of each asks.
    expect(setters[1]?.mock.calls.filter(([layer]) => layer === LAYERS.coverageHeat)).toEqual([[LAYERS.coverageHeat, 'visibility', 'visible']]);
  });

  test('skipped on through its schedule (`Schedule.skipFrom`): the change drawn in part to its end; between changes, on to where the next draws, framed before it; then past it', () => {
    const { fake, frame, ready, playheads, skip, stand, playheadNow, stepNow } = mapOf();
    ready();
    stand(playheads.after(1, 0.5));
    skip();
    frame();
    expect(playheadNow()).toMatchObject({ cursor: 2, progress: 0 });
    const moves = fake.moves.length;
    skip();
    frame();
    expect(playheadNow()).toMatchObject({ cursor: 2, time: playheads.dateOf(2), progress: 0 });
    expect(stepNow()).toMatchObject({ index: 2, phase: 'draw' });
    expect(fake.moves.length).toBeGreaterThan(moves);
    skip();
    frame();
    expect(playheadNow()).toMatchObject({ cursor: 3, progress: 0 });
  });

  test('zooms a step in and out, and jumps to a view at once', () => {
    const { map, fake, settle, ready } = mapOf();
    ready();
    const zoom = fake.view.zoom;
    map.zoomIn();
    settle();
    expect(fake.view.zoom).toBe(zoom + 1);
    map.zoomOut();
    settle();
    expect(fake.view.zoom).toBe(zoom);
    map.jumpTo({ center: [0.01, 51.5], zoom: 13 });
    expect(fake.moves.at(-1)).toMatchObject({ kind: 'jump', target: [0.01, 51.5], options: { zoom: 13 } });
  });

  test("tells the app where it looks once the camera comes to rest: from a hand's move, or from one of its own", () => {
    const { map, fake, frame, settle, ready, named } = mapOf();
    ready();
    settle();
    const told = named('view').length;
    // A hand's move ends carrying the hand's own event; the camera's own jumps carry none.
    Object.assign(fake.view, { center: [0.02, 51.4], zoom: 12 });
    fake.fire('moveend', {});
    frame();
    expect(named('view')).toHaveLength(told);
    fake.fire('moveend', { originalEvent: {} });
    frame();
    expect(named('view').slice(told)).toEqual([{ center: [0.02, 51.4], zoom: 12 }]);
    map.zoomIn();
    settle();
    frame();
    expect(named('view').slice(told)).toEqual([
      { center: [0.02, 51.4], zoom: 12 },
      { center: [0.02, 51.4], zoom: 13 },
    ]);
  });

  test('reports the station clicked, or none for a click away from any, once ready; and points at a station under the cursor', () => {
    const { fake, frame, ready, named } = mapOf();
    fake.rendered.push({ properties: { id: 'b' } });
    fake.fire('click', { point: [0, 0] });
    frame();
    expect(named('stationClick')).toEqual([]);
    ready();
    fake.fire('click', { point: [0, 0] });
    fake.rendered.length = 0;
    fake.fire('click', { point: [0, 0] });
    frame();
    expect(named('stationClick')).toEqual(['b', null]);
    fake.fire('mouseenter');
    expect(fake.canvas.style.cursor).toBe('pointer');
    fake.fire('mouseleave');
    expect(fake.canvas.style.cursor).toBe('');
  });

  test('draws the network on a minimap, frames another network on it, colours it with the theme, and takes it down with the map', () => {
    const container = document.createElement('div');
    const { map, mini, ready } = mapOf({ minimapContainer: container });
    ready();
    mini.fire('style.load');
    expect(mini.featuresIn(MINIMAP_SOURCES.lines).length).toBeGreaterThan(0);
    const fits = mini.moves.length;
    map.update(withPlan());
    expect(mini.moves.slice(fits)).toEqual([expect.objectContaining({ kind: 'fit' })]);
    map.update({ theme: 'light' });
    const box = container.querySelector<HTMLElement>(`.${MINIMAP_VIEWPORT_CLASS}`);
    expect(box?.style.getPropertyValue(MINIMAP_VIEWPORT_COLOR)).toBe(PALETTES.light.viewport);
    map.destroy();
    expect([mini.isRemoved(), container.childElementCount]).toEqual([true, 0]);
  });

  test('takes it all down once: the map removed, no frames, no events, and every later call does nothing', () => {
    const { map, fake, frame, ready, events, pending, playheads } = mapOf();
    ready();
    const delivered = events.length;
    map.destroy();
    expect([map.status, fake.isRemoved(), pending.length]).toEqual(['destroyed', true, 0]);
    map.update({ viewMode: '3d', time: playheads.end() });
    map.zoomIn();
    map.zoomOut();
    map.fitNetwork();
    map.jumpTo({ center: [0, 0], zoom: 1 });
    map.destroy();
    fake.fire('click', { point: [0, 0] });
    frame();
    expect(events).toHaveLength(delivered);
    expect([fake.view.zoom, fake.moves.filter(move => move.kind === 'jump' && move.options.zoom === 1)]).toEqual([10, []]);
  });

  test('a listener may destroy the map: no frame is asked for after it', () => {
    const { map, ready, pending } = mapOf({ on: { status: () => map.destroy() } });
    ready();
    expect([map.status, pending.length]).toEqual(['destroyed', 0]);
  });

  test('installs its layers once, however often the style says it loaded', () => {
    const { fake, ready } = mapOf();
    ready();
    const layers = fake.layers.size;
    fake.fire('style.load');
    expect(fake.layers.size).toBe(layers);
  });

  test('opens on a linked view as it is, its centre in the middle of what the panels leave; else fits the network clear of them', () => {
    const cover = { top: 0, right: 0, bottom: 0, left: 300 };
    const linked = mapOf({ props: { cover }, options: { view: { center: [0.01, 51.5], zoom: 13 } } });
    expect([linked.fake.view.cover, linked.fake.moves]).toEqual([cover, []]);
    const fitted = mapOf({ props: { cover } });
    expect(fitted.fake.moves).toEqual([expect.objectContaining({ kind: 'jump', options: expect.objectContaining({ padding: cover }) })]);
  });

  test('turned into 3D on its way to a change, tilts and goes on to it: down to where its stretch grows from, riding along it as it grows', () => {
    const { fake, frame, ready, playheads, clock, stand, see, stepNow } = mapOf();
    ready();
    stand(playheads.before(1));
    clock.playing = true;
    for (let tick = 0; tick < 50 && stepNow() === null; tick++) frame();
    see('3d');
    // Once it has joined its plan and the change draws, red opening B – C – D eastward, it rides east along it, tilted.
    let tick = 0;
    for (; tick < 80 || (tick < 1000 && (stepNow()?.progress ?? 0) < 0.9); tick++) frame();
    const riding = { lng: fake.view.center[0], pitch: fake.view.pitch };
    for (let more = 0; more < 30; more++) frame();
    expect([riding.pitch, fake.view.pitch]).toEqual([VIEW_3D_PITCH, VIEW_3D_PITCH]);
    expect(fake.view.center[0]).toBeGreaterThan(riding.lng);
    expect(riding.lng).toBeGreaterThan(0.0144 - 0.005);
  });

  test('a free camera starts each change after a beat, the camera left where it is', () => {
    /**
     * Frames from playing until the first change grows.
     *
     * @param camera - How the camera moves.
     * @returns The frames, and whether the camera moved meanwhile.
     */
    const framesToGrow = (camera: MapProps['camera']) => {
      const { fake, frame, ready, playheads, clock, stand, stepNow } = mapOf({ props: { camera } });
      ready();
      stand(playheads.before(1));
      const moves = fake.moves.length;
      clock.playing = true;
      let frames = 0;
      for (; frames < 1000 && stepNow()?.phase !== 'draw'; frames++) frame();
      return { frames, moved: fake.moves.length > moves };
    };
    const free = framesToGrow('free');
    const follow = framesToGrow('follow');
    expect(free.moved).toBe(false);
    expect(follow.moved).toBe(true);
    expect(free.frames).toBeLessThan(follow.frames);
  });
});
