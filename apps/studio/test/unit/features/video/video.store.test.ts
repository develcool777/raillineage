import { clockAt, clockOn } from '@raillineage/core/clock.utils';
import { AROUND_TINY } from '@raillineage/engine/testing/boundaries';
import { tinyNetwork } from '@raillineage/engine/testing/tinyNetwork';
import { mapOnStandIn, standInMap } from '@raillineage/map/testing/standInMap';
import type { Network } from '@raillineage/parser/network.types';
import { asCity, lineId } from '@raillineage/parser/testing/ids';
import { keysOf } from '@raillineage/utils/collection.utils';
import { dayOf } from '@raillineage/utils/date.utils';
import { required } from '@raillineage/utils/required.utils';
import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, test, vi } from 'vitest';
import { type ServedAnswer, type ServedRequest, serveRoutes } from '@test/support/server.utils';
import { LOUDNESS, MUSIC_LEVELS, SOUND_VOICES } from '~/features/video/sound/sound.constants';
import { instrumentOf, toneOf } from '~/features/video/sound/sound.utils';
import { END_HOLD_MS, SCENE_MS, SHORT_HISTORY_SECONDS, VIDEO_MAP_TEXT, VIDEO_PLAN_PACE, VIDEO_SPEED } from '~/features/video/video.constants';
import { useVideoStore } from '~/features/video/video.store';
import type { VideoScene, VideoSize } from '~/features/video/video.types';
import { frameAt } from '~/features/video/video.utils';
import { NARRATION_GAPS, VOICE_ROUTE } from '~/features/video/voice/voice.constants';
import { SAMPLE_RATE } from '~/node/recorder/soundtrack.constants';

/** How long the end card shows, ms, with nothing said over it. */
const END_MS = SCENE_MS.end ?? 0;

/**
 * A sentence said, its samples at the soundtrack's rate: as long as asked, a steady quarter of full scale.
 *
 * @param seconds - How long it takes to say.
 * @returns Its samples.
 */
const clipLasting = (seconds: number): Float32Array<ArrayBuffer> => new Float32Array(Math.round(seconds * SAMPLE_RATE)).fill(0.25);

/**
 * A sentence said, as the dev server answers it: its samples' bytes.
 *
 * @param seconds - How long it takes to say.
 * @returns The answer.
 */
const saidLasting = (seconds: number): ServedAnswer => {
  const clip = clipLasting(seconds);
  return { bytes: new Uint8Array(clip.buffer, clip.byteOffset, clip.byteLength) };
};

/**
 * The sentence a request to the voice asks said.
 *
 * @param request - The request.
 * @returns The sentence; none for a request not so.
 */
const sentenceIn = ({ body }: ServedRequest): string =>
  typeof body === 'object' && body !== null && 'sentence' in body && typeof body.sentence === 'string' ? body.sentence : '';

describe('VideoStore', () => {
  /** The test network's outline, served as a fetch reads one. */
  const OUTLINE = `data:application/json,${encodeURIComponent(JSON.stringify(AROUND_TINY))}`;

  /**
   * A video opened on a network in a frame, its map made and ready, its outline come.
   *
   * @param size - The frame's size: wide, or tall for a Short.
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @param speed - How fast it plays.
   * @returns The store.
   */
  const readyIn = async (size: VideoSize, network: Network, plan: string | null, speed = 2) => {
    setActivePinia(createPinia());
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size, viewMode: '3d', speed, outline: OUTLINE, plan });
    const { map } = standInMap();
    store.ATTACH(map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    return store;
  };

  /**
   * A video opened on a network in a wide frame, its map made and ready, its outline come.
   *
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @returns The store.
   */
  const readyVideo = async (network = tinyNetwork(), plan: string | null = null) => readyIn({ width: 1920, height: 1080 }, network, plan);

  /**
   * The video's film, once opened.
   *
   * @param store - The video's store.
   * @returns The film.
   */
  const filmOf = (store: ReturnType<typeof useVideoStore>) => required(store.film ?? undefined, "the video's film");

  /**
   * When a beat of the video starts, seconds into it: its first of a scene.
   *
   * @param store - The video's store.
   * @param scene - The beat's scene.
   * @param after - Its first after this place in the script.
   * @returns Seconds into the video.
   */
  const startOf = (store: ReturnType<typeof useVideoStore>, scene: VideoScene, after = -1) =>
    filmOf(store).startOf(store.script.findIndex((beat, place) => place > after && beat.scene === scene));

  /**
   * Moves the page's clock to a time of the video, started at the page's 0: to the microsecond the video
   * reads its time to (`videoSecondsOf`), at or after it.
   *
   * @param store - The video's store.
   * @param seconds - Seconds into the video.
   */
  const tickTo = (store: ReturnType<typeof useVideoStore>, seconds: number) => store.TICK(Math.ceil(seconds * 1_000_000) / 1000);

  /**
   * A video started at the page's 0, ready as `readyVideo` makes it.
   *
   * @param network - The city's network.
   * @param plan - The plan its address names; `null` for none.
   * @returns The store.
   */
  const startedVideo = async (network = tinyNetwork(), plan: string | null = null) => {
    const store = await readyVideo(network, plan);
    store.START();
    return store;
  };

  test("is ready once its map is and its outline has come, at its film's start: the network as the video leaves it, close in at its heart, dark, as a video's map looks", async () => {
    const store = await readyVideo();
    expect(store.scene).toBe('ready');
    expect(store.pageState).toBe('ready');
    expect(store.boundary).toEqual(AROUND_TINY);
    const film = filmOf(store);
    expect(store.mapProps).toEqual({ text: VIDEO_MAP_TEXT, theme: 'dark', boundary: AROUND_TINY, streetLabels: false, boldPlans: true, ...film.propsAt(0) });
    expect(store.mapProps).toMatchObject({ facts: store.facts, time: store.facts?.playheads.end() });
    // Each station by its own name first.
    expect(store.mapProps?.text.names({ name: 'D', otherNames: ['Д'] })).toEqual({ name: 'Д', otherNames: ['D'] });
    // Its camera close in at the network's heart.
    const heart = store.facts?.asOf(store.facts.playheads.end()).heart();
    expect(film.poseAt(0).center).toEqual(store.facts?.coordinateOf(required(heart ?? undefined, 'its heart')));
    expect(film.poseAt(0).pitch).toBeGreaterThan(0);
  });

  test('stands at its start until it is started, and takes the map being ready once', async () => {
    const store = await readyVideo();
    const shown = store.mapProps;
    store.MAP_READY();
    store.TICK(5000);
    expect(store.scene).toBe('ready');
    expect(store.seconds).toBe(0);
    expect(store.mapProps).toEqual(shown);
    expect(store.score.cues.length).toBeGreaterThan(0);
    // Started at 5 s on the page's clock: its time counts from there.
    store.START();
    store.START();
    store.TICK(6000);
    expect(store.seconds).toBe(1);
    expect(store.scene).toBe('title');
  });

  test("comes to each beat at its time however its clock got there: a frame at a time, as a recorder moves it, the title's end the history's first", async () => {
    const store = await readyVideo();
    // Its clock a sum of frames, as a recording's is, started after some of them.
    let clock = 0;
    const frames = (count: number) => {
      for (let frame = 0; frame < count; frame++) {
        clock += 1000 / 30;
        store.TICK(clock);
      }
    };
    frames(74);
    store.START();
    const history = startOf(store, 'history');
    frames(Math.round(history * 30));
    expect([store.seconds, store.scene]).toEqual([history, 'history']);
  });

  test("plays its film from its start, each beat at its time: the title, the history, the whole network, its numbers, the end card and the outro, then over, the map shown the film's frame at each", async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const scenes = store.script.map((_, place) => {
      tickTo(store, film.startOf(place) + film.secondsOf(place) / 2);
      expect(store.mapProps).toMatchObject(film.propsAt(store.seconds));
      expect(store.elapsed).toBeCloseTo((film.secondsOf(place) / 2) * 1000);
      return store.scene;
    });
    // Ready lasts no time: the title starts with the video.
    expect(scenes).toEqual(['title', 'title', 'history', 'overview', 'insights', 'end', 'outro', 'done']);
    expect(store.pageState).toBe('done');
    tickTo(store, film.length + 60);
    expect(store.scene).toBe('done');
    expect(store.planFacts).toBeNull();
  });

  test('shows any time of its film the same, whatever frames came before: a jump back as played to', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const step = required(film.steps[1], 'a change');
    const seen = () => ({ props: store.mapProps, scene: store.scene, elapsed: store.elapsed, caption: store.caption?.index, layers: store.layers });
    for (let frame = 0; frame * 50 < (step.drawStart + 0.3) * 1000; frame++) store.TICK(frame * 50);
    tickTo(store, step.drawStart + 0.3);
    const played = { ...seen(), day: dayOf(store.time?.time ?? 0), cursor: store.time?.cursor };
    tickTo(store, film.length - 1);
    tickTo(store, step.drawStart + 0.3);
    expect({ ...seen(), day: dayOf(store.time?.time ?? 0), cursor: store.time?.cursor }).toEqual(played);
    expect(played.caption).toBe(step.index);
  });

  test('stands still where it is paused however the clock moves, plays on from there, and from its start again once over', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    expect(store.playing).toBe(true);
    tickTo(store, startOf(store, 'history') + 1);
    store.PAUSE();
    const seen = () => ({ seconds: store.seconds, props: store.mapProps, scene: store.scene, layers: store.layers });
    const held = seen();
    store.TICK(store.now + 5000);
    expect([store.playing, seen()]).toEqual([false, held]);
    store.PLAY();
    store.TICK(store.now + 500);
    expect(store.playing).toBe(true);
    expect(store.seconds).toBeCloseTo(held.seconds + 0.5, 6);
    // Played to its end, it is over; played again, from its start.
    store.TICK(store.now + film.length * 1000);
    expect([store.seconds, store.playing, store.scene]).toEqual([film.length, false, 'done']);
    store.PLAY();
    expect([store.seconds, store.playing, store.scene]).toEqual([0, true, 'title']);
  });

  test('stands at any time asked, shown as played to it: still if it stood still, playing on from there if it played, held to the video', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const step = required(film.steps[1], 'a change');
    const moment = Math.ceil((step.drawStart + 0.3) * 1_000_000) / 1_000_000;
    const seen = () => ({
      props: store.mapProps,
      scene: store.scene,
      elapsed: store.elapsed,
      caption: store.caption?.index,
      layers: store.layers,
      day: dayOf(store.time?.time ?? 0),
    });
    tickTo(store, moment);
    const played = seen();
    tickTo(store, film.length - 1);
    store.PAUSE();
    store.SEEK(moment);
    expect([store.seconds, store.playing, seen()]).toEqual([moment, false, played]);
    store.TICK(store.now + 1000);
    expect(store.seconds).toBe(moment);
    store.PLAY();
    store.SEEK(startOf(store, 'overview'));
    store.TICK(store.now + 250);
    expect(store.playing).toBe(true);
    expect(store.seconds).toBeCloseTo(startOf(store, 'overview') + 0.25, 6);
    store.SEEK(-5);
    expect(store.seconds).toBe(0);
    store.SEEK(film.length + 5);
    expect([store.seconds, store.playing, store.scene]).toEqual([film.length, false, 'done']);
  });

  test('stands at the very time asked, however fine: each beat from its first moment, and over at its end, so it plays again from its start', async () => {
    // At 1.5 times as fast, its beats' times run past the microsecond.
    const store = await readyIn({ width: 1920, height: 1080 }, tinyNetwork(), null, 1.5);
    store.START();
    const film = filmOf(store);
    const places = store.script.map((_, place) => place).filter(place => film.secondsOf(place) > 0);
    expect(places.map(place => film.startOf(place)).some(start => Math.round(start * 1_000_000) / 1_000_000 !== start)).toBe(true);
    const stood = places.map(place => {
      store.SEEK(film.startOf(place));
      return [store.seconds, store.beatIndex];
    });
    expect(stood).toEqual(places.map(place => [film.startOf(place), place]));
    store.SEEK(film.length);
    expect([store.seconds, store.playing, store.scene]).toEqual([film.length, false, 'done']);
    store.PLAY();
    expect([store.seconds, store.playing, store.scene]).toEqual([0, true, 'title']);
  });

  test("steps a frame at a time on its recording's frames, frame n at n / fps, stood still, held to its first and its last", async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const atFrame = (frame: number) => frame / 30;
    // 2.004 s into it is frame 60 at 30 fps.
    tickTo(store, 2.004);
    store.STEP(1, 30);
    expect([store.playing, store.seconds]).toEqual([false, atFrame(61)]);
    store.STEP(-2, 30);
    store.TICK(store.now + 1000);
    expect(store.seconds).toBe(atFrame(59));
    store.STEP(-1000, 30);
    expect(store.seconds).toBe(0);
    store.STEP(1_000_000, 30);
    expect(store.seconds).toBe(atFrame(frameAt(film.length, 30)));
  });

  test('takes no play, pause, time or frame asked of it before it is started', async () => {
    const store = await readyVideo();
    store.PLAY();
    store.PAUSE();
    store.SEEK(10);
    store.STEP(5, 30);
    store.TICK(5000);
    expect([store.playback, store.seconds, store.scene, store.playing]).toEqual([null, 0, 'ready', false]);
  });

  test('dates each frame as the film has it: where its play stands on the history, and held where a beat holds it, kept from the frame before while it says the same', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    const facts = required(store.facts ?? undefined, 'the network');
    const step = required(film.steps[2], 'a change');
    tickTo(store, step.drawStart + 0.2);
    const time = required(film.propsAt(store.seconds).time, 'its time');
    expect(typeof time).toBe('number');
    const schedule = required(film.scheduleAt(store.seconds) ?? undefined, 'the play');
    expect(store.time).toEqual(clockOn(facts, schedule, Number(time), null).time);
    const shown = store.time;
    // A thousandth of a second on: the same day, the change as far drawn to the hundredth.
    tickTo(store, step.drawStart + 0.201);
    expect(store.time).toBe(shown);
    tickTo(store, startOf(store, 'overview') + 1);
    expect(store.time).toEqual(clockAt(facts, facts.playheads.end()).time);
  });

  test('captions each change as it starts, its stations named, and fades it out once it goes', async () => {
    const store = await startedVideo();
    const film = filmOf(store);
    expect(store.caption).toBeNull();
    const [first, second] = [required(film.steps[0], 'the first change'), required(film.steps[1], 'the second')];
    tickTo(store, first.start + 0.3);
    expect(store.caption).toMatchObject({ index: first.index, line: lineId('red'), lineName: 'Червона лінія' });
    expect(store.layers.caption).toBeCloseTo(0.5);
    tickTo(store, first.end + 0.3);
    // Gone as the clock runs on to the next: half faded.
    expect(second.start).toBeGreaterThan(first.end + 0.6);
    expect(store.caption?.index).toBe(first.index);
    expect(store.layers.caption).toBeCloseTo(0.5);
    tickTo(store, second.start);
    expect(store.caption?.index).toBe(second.index);
    expect(store.layers.caption).toBeCloseTo(0, 5);
  });

  test('plays a Short in a tall frame: its history alone, as fast as fits it in, the whole network held flat, its camera free, then its end card', async () => {
    const network = tinyNetwork();
    const store = await readyIn({ width: 1080, height: 1920 }, network, keysOf(network.plans ?? {})[0] ?? null);
    expect(store.cut).toBe('short');
    expect(store.planFacts).toBeNull();
    store.START();
    const film = filmOf(store);
    const history = store.script.findIndex(beat => beat.scene === 'history');
    tickTo(store, film.startOf(history) + 1);
    expect(store.scene).toBe('history');
    expect(store.mapProps).toMatchObject({ viewMode: '2d', camera: 'free' });
    expect(film.secondsOf(history)).toBeCloseTo(SHORT_HISTORY_SECONDS);
    tickTo(store, startOf(store, 'end') + 1);
    expect(store.scene).toBe('end');
    tickTo(store, film.length);
    expect(store.pageState).toBe('done');
  });

  test("scores its film whole, timed from its start: a swell as its title rises, the music, and each change as it starts to draw, each station as it comes on its line's instrument; opened afresh, the new network's", async () => {
    const store = await readyVideo();
    const film = filmOf(store);
    expect(store.score.cues.slice(0, 2)).toEqual([
      { atMs: 0, tone: SOUND_VOICES.swell.tone, loudness: LOUDNESS[SOUND_VOICES.swell.role] },
      { atMs: 0, music: MUSIC_LEVELS.history },
    ]);
    const first = required(film.steps[0], 'the first change');
    const red = instrumentOf(
      lineId('red'),
      required(store.facts ?? undefined, 'the network')
        .lines()
        .map(line => line.id),
    );
    expect(store.score.cues).toContainEqual({ atMs: first.drawStart * 1000, tone: toneOf('opens', 0, red), loudness: LOUDNESS[SOUND_VOICES.opens.role] });
    const cues = store.score.cues;
    store.OPEN({ network: asCity(tinyNetwork()), size: { width: 1920, height: 1080 }, viewMode: '2d', speed: 2, outline: OUTLINE, plan: null });
    expect(store.score.cues).not.toBe(cues);
    expect(store.film).not.toBe(film);
  });

  test('plays the history, the whole network, its numbers, the end card over them, and the outro, at the speed asked, playing no plan unless asked', async () => {
    const store = await startedVideo();
    tickTo(store, startOf(store, 'history') + 1);
    expect(store.scene).toBe('history');
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '3d', speed: 2, overlay: null });
    tickTo(store, startOf(store, 'overview') + 1);
    // At the history's end, all of it played, flat.
    expect(store.time).toMatchObject(required(store.facts ?? undefined, 'the network').playheads.end());
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: null });
    tickTo(store, startOf(store, 'insights') + 1);
    expect(store.mapProps).toMatchObject({ facts: store.facts, viewMode: '2d', overlay: { kind: 'coverage' } });
    tickTo(store, startOf(store, 'end') + 1);
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
    tickTo(store, startOf(store, 'outro') + 1);
    // The outro: the whole network alone, flat, the panels and their coverage gone.
    expect(store.pageState).toBe('playing');
    expect(store.insights).toBeNull();
    expect(store.mapProps).toMatchObject({ viewMode: '2d', overlay: null });
    expect(store.planFacts).toBeNull();
  });

  test('goes on past its numbers to the plan its address names, whatever its status, on its own network, faster, and ends on it built', async () => {
    const network = tinyNetwork();
    const named = keysOf(network.plans ?? {})[0] ?? null;
    for (const plan of Object.values(network.plans ?? {})) {
      plan.status = 'concept';
      plan.names = { uk: 'Продовження' };
    }
    const store = await startedVideo(network, named);
    const laid = store.planFacts;
    expect(laid?.plan).toBe(named);
    // It opens on it built.
    expect(store.mapProps).toMatchObject({ facts: laid, time: laid?.playheads.end() });
    tickTo(store, startOf(store, 'history') + 1);
    expect(store.mapProps).toMatchObject({ facts: store.facts, speed: 2 });
    expect(store.plan).toBeNull();
    tickTo(store, startOf(store, 'plan') + 0.5);
    expect(store.scene).toBe('plan');
    // Named in the city's own language first, as the video names everything, English under it.
    expect(store.plan).toMatchObject({ id: named, name: 'Продовження', otherNames: ['Extension'] });
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '3d', overlay: null, boldPlans: true, speed: 2 * VIDEO_PLAN_PACE });
    // Its finale: the network with it built, flat, today's coverage and what the plan gains drawn; its end card from its scene on.
    const finale = store.script.findIndex(beat => beat.scene === 'plan');
    tickTo(store, startOf(store, 'overview', finale) + 1);
    expect(store.time).toMatchObject(required(laid ?? undefined, 'the plan laid').playheads.end());
    expect(store.mapProps).toMatchObject({ facts: laid, viewMode: '2d', overlay: { kind: 'coverage', gain: true } });
    expect(store.planGain).toBeNull();
    tickTo(store, startOf(store, 'end') + 1);
    expect(store.planGain?.map(gain => gain.label)).toContain('Stations');
    // The plan's card stays as the outro comes, to fade there, rather than the city's taking its place.
    tickTo(store, startOf(store, 'outro') + 1);
    expect(store.planGain).not.toBeNull();
    expect(store.planFacts).toBe(laid);
  });

  test("draws the plan on the map itself from the store's props: the film's frame there, on the plan's own network", async () => {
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
    tickTo(store, startOf(store, 'plan') + 0.5);
    map.update(required(store.mapProps ?? undefined, 'the props'));
    frame();
    expect(store.mapProps).toMatchObject({ facts: store.planFacts, film: { film: store.film, seconds: store.seconds } });
    expect(map.drawn).toBe(true);
  });

  test("has its plan's narration said before it is ready, one sentence at a time, each name the city gives the sounds of marked with them, kept to be heard, says it sentence by sentence from the plan's start, and slows the whole plan evenly to say it all", async () => {
    const network = tinyNetwork();
    const named = required(keysOf(network.plans ?? {})[0], 'a plan');
    required(network.plans?.[named], 'the plan').narration = ['Red runs on.', 'It reaches E.'];
    network.pronunciations = { Red: 'ɹˈɛd' };
    setActivePinia(createPinia());
    const answers: ((seconds: number) => void)[] = [];
    const asked = serveRoutes({
      [VOICE_ROUTE]: () =>
        new Promise(resolve => {
          answers.push(seconds => resolve(saidLasting(seconds)));
        }),
    });
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size: { width: 1920, height: 1080 }, viewMode: '3d', speed: 2, outline: OUTLINE, plan: named });
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    await expect.poll(() => store.outlineSettled).toBe(true);
    // Its sentences asked all at once, the voice saying them one after another: loading till the last is said.
    await expect.poll(() => answers.length).toBe(2);
    answers[0]?.(4);
    expect(store.pageState).toBe('loading');
    answers[1]?.(3);
    await expect.poll(() => store.pageState).toBe('ready');
    expect(asked).toEqual([
      { route: VOICE_ROUTE, request: { method: 'POST', body: { sentence: '[Red](/ɹˈɛd/) runs on.' } } },
      { route: VOICE_ROUTE, request: { method: 'POST', body: { sentence: 'It reaches E.' } } },
    ]);
    // Each kept as said, to be heard, and as long as its samples last.
    expect(store.clips.get('It reaches E.')).toEqual(clipLasting(3));
    expect(store.spoken).toEqual({ '[Red](/ɹˈɛd/) runs on.': 4, 'It reaches E.': 3 });
    const film = filmOf(store);
    const planAt = startOf(store, 'plan') * 1000;
    const { lead } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue)).toEqual([
      { atMs: planAt + lead * 1000, says: '[Red](/ɹˈɛd/) runs on.', loudness: LOUDNESS.voice },
      { atMs: planAt + required(store.narration.said[1], 'the second sentence').atSeconds * 1000, says: 'It reaches E.', loudness: LOUDNESS.voice },
    ]);
    // The music held lower from the plan's start, under every sentence alike.
    expect(store.score.cues.filter(cue => 'music' in cue)).toEqual([
      { atMs: 0, music: MUSIC_LEVELS.history },
      { atMs: planAt, music: MUSIC_LEVELS.plan },
    ]);
    // So short a plan, played at its own pace, would be over before the words are: the whole of it is slowed until they fit.
    const plan = store.script.findIndex(beat => beat.scene === 'plan');
    expect(film.secondsOf(plan)).toBeCloseTo(store.narration.seconds, 1);
    expect(film.propsAt(film.startOf(plan) + 0.1).speed).toBeLessThan(2 * VIDEO_PLAN_PACE);
    vi.unstubAllGlobals();
  });

  test("says a plan's closing over its end card, its figures rolling on one after another as it is said, its chord after the words, and holds the card after them", async () => {
    const network = tinyNetwork();
    const named = required(keysOf(network.plans ?? {})[0], 'a plan');
    required(network.plans?.[named], 'the plan').narration = ['Red runs on.'];
    required(network.plans?.[named], 'the plan').closing = ['Red gains a station.', 'It reaches more of the city.'];
    setActivePinia(createPinia());
    const lengths = new Map([
      ['Red runs on.', 2],
      ['Red gains a station.', 6],
      ['It reaches more of the city.', 7],
    ]);
    const asked = serveRoutes({ [VOICE_ROUTE]: request => saidLasting(lengths.get(sentenceIn(request)) ?? 0) });
    const store = useVideoStore();
    store.OPEN({ network: asCity(network), size: { width: 1920, height: 1080 }, viewMode: '2d', speed: VIDEO_SPEED, outline: OUTLINE, plan: named });
    store.ATTACH(standInMap().map);
    store.MAP_READY();
    await expect.poll(() => store.pageState).toBe('ready');
    expect(asked.map(({ request }) => sentenceIn(request))).toEqual(['Red runs on.', 'Red gains a station.', 'It reaches more of the city.']);
    store.START();
    const endAt = startOf(store, 'end') * 1000;
    const { lead, breath } = NARRATION_GAPS;
    expect(store.score.cues.filter(cue => 'says' in cue).slice(1)).toEqual([
      { atMs: endAt + lead * 1000, says: 'Red gains a station.', loudness: LOUDNESS.voice },
      { atMs: endAt + required(store.closing.said[1], 'the second sentence').atSeconds * 1000, says: 'It reaches more of the city.', loudness: LOUDNESS.voice },
    ]);
    const saidMs = (lead + 6 + breath + 7) * 1000;
    expect(saidMs + END_HOLD_MS).toBeGreaterThan(END_MS);
    // The card's chord rings as the last word ends, not under the first.
    const chord = SOUND_VOICES.end.tone;
    expect(store.score.cues.filter(cue => 'tone' in cue && cue.tone === chord)).toEqual([{ atMs: endAt + saidMs, tone: chord, loudness: LOUDNESS.close }]);
    // The first figure rolls on as the closing starts, the last still on today's until its share of the words.
    tickTo(store, (endAt + lead * 1000 + 500) / 1000);
    const [first, ...rest] = store.planFigures;
    expect(first?.count.now).toBeGreaterThan(first?.gain.from ?? Infinity);
    expect(rest.at(-1)?.count.now).toBe(rest.at(-1)?.gain.from);
    tickTo(store, (endAt + saidMs) / 1000);
    expect(store.planFigures.map(({ count }) => count.now)).toEqual(store.planFigures.map(({ gain }) => gain.to));
    tickTo(store, (endAt + saidMs + END_HOLD_MS - 1) / 1000);
    expect(store.scene).toBe('end');
    tickTo(store, (endAt + saidMs + END_HOLD_MS) / 1000);
    expect(store.scene).toBe('outro');
    vi.unstubAllGlobals();
  });

  test('is heard where it is watched until muted, and the next video opened stays muted until it is heard again', async () => {
    const store = await readyVideo();
    expect(store.muted).toBe(false);
    store.MUTE();
    store.OPEN({ network: asCity(tinyNetwork()), size: { width: 1920, height: 1080 }, viewMode: '2d', speed: VIDEO_SPEED, outline: OUTLINE, plan: null });
    expect(store.muted).toBe(true);
    store.UNMUTE();
    expect(store.muted).toBe(false);
  });

  test('stays loading when the dev server cannot say its sentences, so it is never recorded without them', async () => {
    setActivePinia(createPinia());
    serveRoutes({ [VOICE_ROUTE]: () => ({ status: 500, body: { error: 'the voice could not say it' } }) });
    const store = useVideoStore();
    await expect(store.LOAD_VOICE(['Red runs on.'])).rejects.toMatchObject({ data: { error: 'the voice could not say it' } });
    expect(store.voiceSettled).toBe(false);
    await store.LOAD_VOICE([]);
    expect(store.voiceSettled).toBe(true);
    vi.unstubAllGlobals();
  });

  test('lays the plan on the network once, for the beats that show it, and takes it off with the network', async () => {
    const network = tinyNetwork();
    const store = await startedVideo(network, keysOf(network.plans ?? {})[0] ?? null);
    const laid = store.planFacts;
    const shownIn = (scene: VideoScene) => {
      tickTo(store, startOf(store, scene) + 0.5);
      return store.mapProps?.facts;
    };
    expect([shownIn('title'), shownIn('history'), shownIn('insights'), shownIn('plan'), shownIn('end')]).toEqual([laid, store.facts, store.facts, laid, laid]);
    expect(store.planFacts).toBe(laid);
    store.RESET();
    expect(store.planFacts).toBeNull();
    expect(store.film).toBeNull();
    expect(store.mapProps).toBeNull();
  });

  test("gives the panels' charts the same numbers every frame, so none is drawn again", async () => {
    const store = await startedVideo();
    const insightsAt = startOf(store, 'insights');
    tickTo(store, insightsAt);
    const series = store.insights?.stationYears;
    expect(series?.length).toBeGreaterThan(0);
    tickTo(store, insightsAt + 1);
    expect(store.insights?.stationYears).toBe(series);
  });

  test("counts the end card's numbers from its scene's start, and rests on them after", async () => {
    const store = await startedVideo();
    expect(store.endCounted).toBe(Infinity);
    tickTo(store, startOf(store, 'end') + 0.5);
    expect(store.endCounted).toBeCloseTo(500);
    tickTo(store, startOf(store, 'outro'));
    expect(store.endCounted).toBe(Infinity);
  });

  test('takes a plan the network does not have for none named', async () => {
    const store = await readyVideo(tinyNetwork(), 'nowhere');
    expect(store.script.filter(beat => beat.plan)).toEqual([]);
  });

  test('has numbers only while the panels show', async () => {
    const store = await startedVideo();
    tickTo(store, startOf(store, 'overview') + 1);
    expect(store.insights).toBeNull();
    tickTo(store, startOf(store, 'insights') + 1);
    expect(store.insights?.stats).toEqual(store.facts?.today().stats());
  });
});
