import { COVERAGE_DEFAULT_METRES } from '@raillineage/engine/coverage.constants';
import { AROUND_TINY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { playSecondsOf } from '@raillineage/map/transitMap.utils';
import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { required } from '@raillineage/utils/required.utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test, vi } from 'vitest';
import { mapOnStandIn, standInMap } from '@test/support/factories/transitMap.utils';
import { LOUDNESS, MUSIC_LEVELS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import { instrumentOf, toneOf } from '~/features/video/sound/sound.utils';
import { END_HOLD_MS, FINALE_RISE_MS, OPENING_REVEAL_MS, SCENE_MS, VIDEO_PLAN_PACE, VIDEO_SPEED, WHOLE_FIT_MS } from '~/features/video/video.constants';
import { useVideoStore } from '~/features/video/video.store';
import type { VideoSize } from '~/features/video/video.types';
import { historySpeedOf, playSeenOf } from '~/features/video/video.utils';
import { NARRATION_GAPS, VOICE_ROUTE } from '~/features/video/voice/voice.constants';

/** How long each scene that moves on by itself shows, ms. */
const { title: TITLE_MS = 0, insights: INSIGHTS_MS = 0, overview: OVERVIEW_MS = 0, end: END_MS = 0, outro: OUTRO_MS = 0 } = SCENE_MS;

describe('VideoStore', () => {
  /** The test network's outline, served as a fetch reads one. */
  const OUTLINE = `data:application/json,${encodeURIComponent(JSON.stringify(AROUND_TINY))}`;

  /**
   * A video opened on a network in a frame, its map made and ready, its outline come.
   *
   * @param size - The frame's size: wide, or tall for a Short.
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @returns The store, and the commands its map was given.
   */
  const readyIn = async (size: VideoSize, network: Network, plan: string | null) => {
    setActivePinia(createPinia());
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size, viewMode: '3d', speed: 2, outline: OUTLINE, plan });
    const { map, commands } = standInMap(() => store.mapProps);
    store.ATTACH(map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    return { store, commands };
  };

  /**
   * Frames on, 50 ms each, the most a frame moves the clock, until the scene shown is over: the history or
   * a plan played to its end.
   *
   * @param store - The video's store.
   */
  const playOut = (store: ReturnType<typeof useVideoStore>) => {
    const playing = store.scene;
    for (let frame = 0; frame < 20_000 && store.scene === playing; frame++) store.TICK(store.now + 50);
  };

  /**
   * A video opened on a network in a wide frame, its map made and ready, its outline come.
   *
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @returns The store, and the commands its map was given.
   */
  const readyVideo = async (network = tinyNetwork(), plan: string | null = null) => readyIn({ width: 1920, height: 1080 }, network, plan);

  test("is ready once its map is, at the network's end, close in at its heart, as asked, at once, and once its outline has come", async () => {
    const { store, commands } = await readyVideo();
    expect(store.scene).toBe('ready');
    expect(store.pageState).toBe('ready');
    expect(store.boundary).toEqual(AROUND_TINY);
    const end = required(store.facts?.playheads.end(), 'the network');
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '3d', time: end });
    expect(store.clock?.playing).toBe(false);
    const heart = store.facts?.asOf(end).heart();
    expect(heart).toBe('a');
    expect(commands.filter(command => command.name !== 'update')).toEqual([{ name: 'closeUp', args: [heart, 0] }]);
  });

  test('opens on the whole network, at once, where it ends with no station on the map', async () => {
    const network = tinyNetwork();
    // Every line closed by 1999.
    for (const segment of network.segments) for (const line of Object.values(segment.lines)) line.close ??= '1999-01-01';
    const { store, commands } = await readyVideo(network);
    expect(store.mapProps?.time).toEqual(store.facts?.playheads.end());
    expect(commands.filter(command => command.name !== 'update')).toEqual([{ name: 'fitNetwork', args: [0] }]);
  });

  test('opens on the plan it plays built, close in, rises to it whole and flat, its title over it, and plays the history from its start on the network as built', async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    const { store, commands } = await readyVideo(network, named);
    const laid = store.planFacts;
    expect(laid?.plan).toBe(named);
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '3d', time: laid?.playheads.end() });
    expect(commands.at(-1)).toEqual({ name: 'closeUp', args: [laid?.asOf(laid.playheads.end()).heart(), 0] });
    store.START();
    expect(store.scene).toBe('title');
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '2d' });
    expect(commands.at(-1)).toEqual({ name: 'fitNetwork', args: [OPENING_REVEAL_MS] });
    expect(store.layers.title).toBe(0);
    store.TICK(TITLE_MS / 2);
    expect(store.layers.title).toBe(1);
    store.TICK(TITLE_MS);
    expect(store.scene).toBe('history');
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '3d', time: store.facts?.playheads.start() });
    expect(store.clock?.playing).toBe(true);
  });

  test('plays a Short in a tall frame: its history alone, as fast as fits it in, the whole network held flat, its camera free, then its end card', async () => {
    const network = tinyNetwork();
    const { store, commands } = await readyIn({ width: 1080, height: 1920 }, network, keysOf(network.plans ?? {})[0] ?? null);
    expect(store.cut).toBe('short');
    expect(store.planFacts).toBeNull();
    expect(store.mapProps?.speed).toBe(
      historySpeedOf(store.script, { speed: 2, viewMode: '3d', size: { width: 1080, height: 1920 } }, required(store.facts ?? undefined, 'the network')),
    );
    store.START();
    expect(commands.at(-1)).toEqual({ name: 'fitNetwork', args: [OPENING_REVEAL_MS] });
    store.TICK(TITLE_MS);
    expect(store.scene).toBe('history');
    expect(store.mapProps).toMatchObject({ viewMode: '2d', camera: 'free', time: store.facts?.playheads.start() });
    playOut(store);
    expect(store.scene).toBe('end');
    store.TICK(store.now + END_MS);
    expect(store.pageState).toBe('done');
  });

  test("asks for its sounds once started, timed from then: a swell as its title rises, a tick as a year goes by, a change as it starts to draw, each station as it appears on its line's instrument, and no hum under a line growing", async () => {
    const { store } = await readyVideo();
    store.SET_STATIONS_SHOWN(1);
    expect(store.score.cues).toEqual([]);
    store.TICK(500);
    store.START();
    expect(store.score.cues).toEqual([
      { atMs: 0, tone: SOUND_VOICES.swell.tone, loudness: LOUDNESS[SOUND_VOICES.swell.role] },
      { atMs: 0, music: MUSIC_LEVELS.history },
    ]);
    store.TICK(500 + TITLE_MS);
    expect(store.scene).toBe('history');
    // Frame by frame, as the camera sets off for the first change and gets there, until it starts to draw.
    for (let frame = 0; frame < 6000 && (store.time?.progress ?? 0) === 0; frame++) store.TICK(store.now + 1000 / 60);
    const drawsAt = store.now - 500;
    expect(store.caption?.index).toBe(0);
    store.SET_STATIONS_SHOWN(1);
    store.TICK(store.now + 500);
    store.SET_STATIONS_SHOWN(3);
    store.SET_STATIONS_SHOWN(3);
    store.TICK(store.now + 500);
    // The red line, the city's first, plays the first instrument.
    const red = instrumentOf(
      lineId('red'),
      required(store.facts ?? undefined, 'the network')
        .lines()
        .map(line => line.id),
    );
    const played = store.score.cues.slice(2);
    const years = played.filter(cue => 'tone' in cue && cue.tone === SOUND_VOICES.year.tone);
    // A year is heard as it goes by, from the history's first on, not as the clock moves within it.
    expect(years.length).toBeGreaterThan(0);
    expect(years.every(cue => cue.atMs >= TITLE_MS && cue.atMs < drawsAt)).toBe(true);
    // The change once, as it starts to draw; a station each time more appear; nothing as the line draws between them. After the title's swell and the music's level.
    expect(played.filter(cue => !years.includes(cue))).toEqual([
      { atMs: drawsAt, tone: toneOf('opens', 0, red), loudness: LOUDNESS[SOUND_VOICES.opens.role] },
      { atMs: drawsAt, tone: toneOf('station', 1, red), loudness: LOUDNESS[SOUND_VOICES.station.role] },
      { atMs: drawsAt + 500, tone: toneOf('station', 2, red), loudness: LOUDNESS[SOUND_VOICES.station.role] },
    ]);
    store.OPEN({ network: asCity(tinyNetwork()), size: { width: 1920, height: 1080 }, viewMode: '3d', speed: 2, outline: OUTLINE, plan: null });
    expect(store.score.cues).toEqual([]);
  });

  /**
   * A video played up to the end of its history.
   *
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @returns The store, and the commands its map was given.
   */
  const pastHistory = async (network = tinyNetwork(), plan: string | null = null) => {
    const video = await readyVideo(network, plan);
    video.store.START();
    video.store.TICK(TITLE_MS);
    playOut(video.store);
    return video;
  };

  test('plays the history, the whole network, its numbers, the end card over them, and the outro, playing no plan unless asked', async () => {
    const { store, commands } = await readyVideo();
    store.START();
    store.TICK(TITLE_MS);
    expect(store.scene).toBe('history');
    expect(store.mapProps?.time).toEqual(store.facts?.playheads.start());
    // At the speed its address asked.
    expect(store.mapProps?.speed).toBe(2);

    playOut(store);
    expect(store.scene).toBe('overview');
    // At the history's end, all of it played.
    expect(store.time).toMatchObject(required(store.facts ?? undefined, 'the network').playheads.end());
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: null });
    expect(commands.slice(-2)).toEqual([
      { name: 'update', args: [store.mapProps] },
      { name: 'fitNetwork', args: [WHOLE_FIT_MS] },
    ]);

    let clock = store.now + OVERVIEW_MS;
    store.TICK(clock);
    expect(store.scene).toBe('insights');
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: { kind: 'coverage' } });
    expect(commands.at(-1)).toEqual({ name: 'fitNetwork', args: [WHOLE_FIT_MS] });

    clock += INSIGHTS_MS;
    store.TICK(clock);
    expect(store.scene).toBe('end');
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
    clock += END_MS;
    store.TICK(clock);
    // The outro: the whole network alone, flat, the panels and their coverage gone.
    expect(store.scene).toBe('outro');
    expect(store.pageState).toBe('playing');
    expect(store.insights).toBeNull();
    expect(store.mapProps).toMatchObject({ viewMode: '2d', overlay: null });
    expect(commands.at(-1)).toEqual({ name: 'fitNetwork', args: [WHOLE_FIT_MS] });
    store.TICK(clock + OUTRO_MS);
    expect(store.pageState).toBe('done');
    expect(store.planFacts).toBeNull();
  });

  test('goes on past its numbers to the plan its address names, whatever its status, on its own network, and ends on it built', async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    for (const plan of Object.values(network.plans ?? {})) {
      plan.status = 'concept';
      plan.names = { uk: 'Продовження' };
    }
    const { store, commands } = await pastHistory(network, named);
    const pastAt = store.now;
    store.TICK(pastAt + OVERVIEW_MS);
    store.TICK(pastAt + OVERVIEW_MS + INSIGHTS_MS);
    expect(store.scene).toBe('plan');
    expect(store.plan?.id).toBe(named);
    // Named in the city's own language first, as the video names everything, English under it.
    expect(store.plan).toMatchObject({ name: 'Продовження', otherNames: ['Extension'] });
    expect(store.mapProps).toMatchObject({ facts: store.planFacts, viewMode: '3d', overlay: null, boldPlans: true });
    const laid = store.planFacts;
    expect(commands.at(-1)).toEqual({ name: 'update', args: [store.mapProps] });
    expect(store.mapProps?.time).toEqual(laid?.playheads.start());
    expect(store.clock?.playing).toBe(true);
    // Its finale, without a cut: the camera rises slowly from the last change to the whole network,
    // lying flat as it goes, room kept for the end card, and stays there to the end, never framing it again;
    // the map shades today's coverage, and what the plan gains spreads over it.
    playOut(store);
    expect(store.scene).toBe('overview');
    expect(store.mapProps?.time).toEqual(laid?.playheads.end());
    expect(store.planFacts).toBe(laid);
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '2d', overlay: { kind: 'coverage', metres: COVERAGE_DEFAULT_METRES, gain: true } });
    expect(store.planGain).toBeNull();
    expect(commands.at(-1)).toEqual({ name: 'fitNetwork', args: [FINALE_RISE_MS] });
    const fits = commands.filter(command => command.name === 'fitNetwork').length;
    const finaleAt = store.now;
    store.TICK(finaleAt + OVERVIEW_MS);
    expect(store.scene).toBe('end');
    expect(store.planGain?.map(gain => gain.label)).toContain('Stations');
    // The plan's card stays as the outro comes, to fade there, rather than the city's taking its place.
    store.TICK(finaleAt + OVERVIEW_MS + END_MS);
    expect(store.scene).toBe('outro');
    expect(store.planGain).not.toBeNull();
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '2d' });
    expect(commands.filter(command => command.name === 'fitNetwork')).toHaveLength(fits);
  });

  test("plays the plan on the plan's own network, on the map itself, as its beat starts: no flush between", async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    setActivePinia(createPinia());
    const store = useVideoStore();
    // No outline, so no coverage to paint on a canvas this test has not got.
    store.OPEN({
      network: asCity(network),
      size: { width: 1920, height: 1080 },
      viewMode: '2d',
      speed: VIDEO_SPEED,
      outline: 'http://127.0.0.1:9/outline.json',
      plan: named,
    });
    const { map, frame, ready } = mapOnStandIn(required(store.mapProps ?? undefined, 'the props'), {});
    store.ATTACH(map);
    ready();
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    store.START();
    store.TICK(TITLE_MS);
    playOut(store);
    const pastAt = store.now;
    store.TICK(pastAt + OVERVIEW_MS);
    store.TICK(pastAt + OVERVIEW_MS + INSIGHTS_MS);
    expect(store.scene).toBe('plan');
    // A frame of the clock through the map's own schedule, then of the map: both on the plan's network.
    store.TICK(store.now + 16);
    frame();
    expect(store.scene).toBe('plan');
    expect(store.clock?.playing).toBe(true);
    expect(store.time).toMatchObject({ cursor: store.planFacts?.playheads.start().cursor, atRest: false });
  });

  test("asks how long its plan's narration takes to say before it is ready, each name the city gives the sounds of marked with them, says it sentence by sentence from the plan's start, and slows the whole plan evenly to say it all", async () => {
    const network = tinyNetwork();
    const named = required(keysOf(network.plans ?? {})[0], 'a plan');
    required(network.plans?.[named], 'the plan').narration = ['Red runs on.', 'It reaches E.'];
    network.pronunciations = { Red: 'ɹˈɛd' };
    setActivePinia(createPinia());
    const asked: { url: string; options: unknown }[] = [];
    let answer: (seconds: Record<string, number>) => void = () => {};
    vi.stubGlobal('$fetch', (url: string, options: unknown) => {
      asked.push({ url, options });
      return new Promise(resolve => {
        answer = seconds => resolve({ seconds });
      });
    });
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size: { width: 1920, height: 1080 }, viewMode: '3d', speed: 2, outline: OUTLINE, plan: named });
    const { map } = standInMap(() => store.mapProps);
    store.ATTACH(map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    expect(store.pageState).toBe('loading');
    expect(asked).toEqual([{ url: VOICE_ROUTE, options: { method: 'POST', body: { sentences: ['[Red](/ɹˈɛd/) runs on.', 'It reaches E.'] } } }]);
    answer({ '[Red](/ɹˈɛd/) runs on.': 4, 'It reaches E.': 3 });
    await expect.poll(() => store.pageState).toBe('ready');
    store.START();
    store.TICK(TITLE_MS);
    playOut(store);
    store.TICK(store.now + OVERVIEW_MS);
    const planAt = store.now + INSIGHTS_MS;
    store.TICK(planAt);
    expect(store.scene).toBe('plan');
    const { lead, breath } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue)).toEqual([
      { atMs: planAt + lead * 1000, says: '[Red](/ɹˈɛd/) runs on.', loudness: LOUDNESS.voice },
      { atMs: planAt + (lead + 4 + breath) * 1000, says: 'It reaches E.', loudness: LOUDNESS.voice },
    ]);
    // The music held lower from the plan's start, under every sentence alike.
    expect(store.score.cues.filter(cue => 'music' in cue)).toEqual([
      { atMs: 0, music: MUSIC_LEVELS.history },
      { atMs: planAt, music: MUSIC_LEVELS.plan },
    ]);
    // So short a plan, played at its own pace, would be over before the words are: it is slowed until they
    // fit, as it plays, its camera flying to each change from where the panels before it left it.
    const networks = { built: store.facts, planned: store.planFacts };
    const seen = required(
      playSeenOf(store.script, store.beatIndex, networks, { viewMode: store.viewMode, size: store.size }) ?? undefined,
      'how the plan is seen',
    );
    const playSeconds = playSecondsOf(required(store.planFacts ?? undefined, 'the plan laid'), seen);
    expect(playSeconds / (2 * VIDEO_PLAN_PACE)).toBeLessThan(store.narration.seconds);
    expect(playSeconds / (store.mapProps?.speed ?? 0)).toBeCloseTo(store.narration.seconds);
    vi.unstubAllGlobals();
  });

  test("says a plan's closing over its end card, its figures rolling on one after another as it is said, its chord after the words, and holds the card after them", async () => {
    const network = tinyNetwork();
    const named = required(keysOf(network.plans ?? {})[0], 'a plan');
    required(network.plans?.[named], 'the plan').narration = ['Red runs on.'];
    required(network.plans?.[named], 'the plan').closing = ['Red gains a station.', 'It reaches more of the city.'];
    setActivePinia(createPinia());
    const asked: unknown[] = [];
    vi.stubGlobal('$fetch', (_url: string, options: unknown) => {
      asked.push(options);
      return Promise.resolve({ seconds: { 'Red runs on.': 2, 'Red gains a station.': 6, 'It reaches more of the city.': 7 } });
    });
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size: { width: 1920, height: 1080 }, viewMode: '2d', speed: VIDEO_SPEED, outline: OUTLINE, plan: named });
    const { map } = standInMap(() => store.mapProps);
    store.ATTACH(map);
    store.MAP_READY();
    await expect.poll(() => store.pageState).toBe('ready');
    expect(asked).toEqual([{ method: 'POST', body: { sentences: ['Red runs on.', 'Red gains a station.', 'It reaches more of the city.'] } }]);
    store.START();
    store.TICK(TITLE_MS);
    playOut(store);
    for (let second = 0; second < 60 && store.scene !== 'plan'; second++) store.TICK(store.now + 1000);
    playOut(store);
    for (let second = 0; second < 60 && store.scene !== 'end'; second++) store.TICK(store.now + 1000);
    const endAt = store.now;
    const { lead, breath } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue).slice(1)).toEqual([
      { atMs: endAt + lead * 1000, says: 'Red gains a station.', loudness: LOUDNESS.voice },
      { atMs: endAt + (lead + 6 + breath) * 1000, says: 'It reaches more of the city.', loudness: LOUDNESS.voice },
    ]);
    const saidMs = (lead + 6 + breath + 7) * 1000;
    expect(saidMs + END_HOLD_MS).toBeGreaterThan(END_MS);
    // The card's chord rings as the last word ends, not under the first.
    const chord = SOUND_VOICES.end.tone;
    expect(store.score.cues.filter(cue => 'tone' in cue && cue.tone === chord)).toEqual([{ atMs: endAt + saidMs, tone: chord, loudness: LOUDNESS.close }]);
    // The first figure rolls on as the closing starts, the last still on today's until its share of the words.
    store.TICK(endAt + lead * 1000 + 500);
    const [first, ...rest] = store.planFigures;
    expect(first?.count.now).toBeGreaterThan(first?.gain.from ?? Infinity);
    expect(rest.at(-1)?.count.now).toBe(rest.at(-1)?.gain.from);
    store.TICK(endAt + END_MS);
    expect(store.scene).toBe('end');
    store.TICK(endAt + saidMs);
    expect(store.planFigures.map(({ count }) => count.now)).toEqual(store.planFigures.map(({ gain }) => gain.to));
    store.TICK(endAt + saidMs + END_HOLD_MS - 1);
    expect(store.scene).toBe('end');
    store.TICK(endAt + saidMs + END_HOLD_MS);
    expect(store.scene).toBe('outro');
    vi.unstubAllGlobals();
  });

  test('stays loading when the dev server cannot say its sentences, so it is never recorded without them', async () => {
    setActivePinia(createPinia());
    vi.stubGlobal('$fetch', () => Promise.reject(new Error('the voice could not say it')));
    const store = useVideoStore();
    await expect(store.LOAD_VOICE(['Red runs on.'])).rejects.toThrow('the voice could not say it');
    expect(store.voiceSettled).toBe(false);
    await store.LOAD_VOICE([]);
    expect(store.voiceSettled).toBe(true);
    vi.unstubAllGlobals();
  });

  test('lays the plan on by the beat alone, once for the beats that share it, and takes it off with the network', async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    const { store } = await readyVideo(network, named);
    const planned = store.script.findIndex(beat => beat.scene === 'plan');
    store.beatIndex = planned - 1;
    expect(store.planFacts).toBeNull();
    store.beatIndex = planned;
    const laid = store.planFacts;
    expect(laid?.plan).toBe(named);
    store.beatIndex = planned + 1;
    expect(store.planFacts).toBe(laid);
    store.beatIndex = planned - 1;
    expect(store.planFacts).toBeNull();
    store.beatIndex = planned;
    store.RESET();
    expect(store.planFacts).toBeNull();
  });

  test('plays the plan faster than the history, each at the speed asked times its pace', async () => {
    const network = tinyNetwork();
    const { store } = await readyVideo(network, keysOf(network.plans ?? {})[0] ?? null);
    store.beatIndex = store.script.findIndex(beat => beat.scene === 'history');
    // Its address asked for 2×.
    expect(store.mapProps?.speed).toBe(2);
    store.beatIndex = store.script.findIndex(beat => beat.scene === 'plan');
    expect(store.mapProps?.speed).toBe(2 * VIDEO_PLAN_PACE);
  });

  test("gives the panels' charts the same numbers every frame, so none is drawn again", async () => {
    const { store } = await pastHistory();
    const insightsAt = store.now + OVERVIEW_MS;
    store.TICK(insightsAt);
    const series = store.insights?.stationYears;
    expect(series?.length).toBeGreaterThan(0);
    store.TICK(insightsAt + 1000);
    expect(store.insights?.stationYears).toBe(series);
  });

  test("counts the end card's numbers from its scene's start, and rests on them after", async () => {
    const { store } = await pastHistory();
    expect(store.endCounted).toBe(Infinity);
    for (let second = 0; second < 40 && store.scene !== 'end'; second++) store.TICK(store.now + 1000);
    expect(store.scene).toBe('end');
    expect(store.endCounted).toBeLessThan(1000);
    store.TICK(store.now + (SCENE_MS.end ?? 0));
    expect(store.endCounted).toBe(Infinity);
  });

  test('takes a plan the network does not have for none named', async () => {
    const { store } = await readyVideo(tinyNetwork(), 'nowhere');
    expect(store.script.filter(beat => beat.plan)).toEqual([]);
  });

  test('has numbers only while the panels show', async () => {
    const { store } = await pastHistory();
    expect(store.insights).toBeNull();
    store.TICK(store.now + OVERVIEW_MS);
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
  });

  test('takes the map being ready once, and plays nothing before the history', async () => {
    const { store } = await readyVideo();
    const ready = store.clock;
    store.MAP_READY();
    store.TICK(store.now + 1000);
    expect(store.scene).toBe('ready');
    expect(store.clock).toBe(ready);
  });
});
